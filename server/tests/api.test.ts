import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { openDatabase } from '../src/db/connection';
import { ensureInitialAdmin } from '../src/db/seed';

let tmpDir = '';
let db: Database.Database;
let server: http.Server;
let baseUrl = '';
let adminToken = '';
let memberToken = '';
let memberId = 0;

async function api(
  method: string,
  urlPath: string,
  opts?: { token?: string; body?: unknown; headers?: Record<string, string> }
) {
  const headers: Record<string, string> = { ...(opts?.headers || {}) };
  if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts?.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? JSON.parse(buf.toString('utf8')) : null;
  return { status: res.status, headers: res.headers, data, buf };
}

describe('EnglishBooks Phase 2 API Integration Suite', () => {
  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-test-'));
    const testDbPath = path.join(tmpDir, 'test.db');
    assert.ok(fs.existsSync(config.dbPath), `Seeded DB must exist at ${config.dbPath}`);
    fs.copyFileSync(config.dbPath, testDbPath);

    db = openDatabase(testDbPath);
    db.exec('DELETE FROM users;');
    ensureInitialAdmin(db, {
      username: 'qa_admin',
      password: 'AdminPassword123!',
      displayName: '测试管理员',
    });

    const app = createApp({
      db,
      mediaDir: config.mediaDir,
      serveWebDist: false,
      disableRateLimit: true,
      silentLogs: true,
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('exposes health check and blocks public registration', async () => {
    const h = await api('GET', '/api/health');
    assert.equal(h.status, 200);
    assert.deepEqual(h.data, { ok: true });
    assert.equal(h.headers.get('x-content-type-options'), 'nosniff');

    const reg = await api('POST', '/api/auth/register', {
      body: { username: 'hacker', password: 'password123' },
    });
    assert.equal(reg.status, 400);
    assert.equal(reg.data.error.code, 'INVITE_CODE_REQUIRED');

    const badReg = await api('POST', '/api/auth/register', {
      body: { inviteCode: 'NO-SUCH-CODE', username: 'hacker', displayName: '测试', email: 'hacker@example.com', password: 'password123' },
    });
    assert.equal(badReg.status, 403);
    assert.equal(badReg.data.error.code, 'INVITE_INVALID');
  });

  it('logs in admin, creates member, enforces RBAC and last-admin protection', async () => {
    const login = await api('POST', '/api/auth/login', {
      body: { username: 'qa_admin', password: 'AdminPassword123!', deviceId: 'dev_admin_1', deviceType: 'desktop' },
    });
    assert.equal(login.status, 200);
    adminToken = login.data.token;
    assert.equal(login.data.user.role, 'admin');

    const adminId = login.data.user.id;
    const selfDisable = await api('PATCH', `/api/admin/users/${adminId}`, {
      token: adminToken,
      body: { status: 'disabled' },
    });
    assert.equal(selfDisable.status, 400);
    assert.equal(selfDisable.data.error.code, 'LAST_ADMIN_PROTECTED');

    const createRes = await api('POST', '/api/admin/users', {
      token: adminToken,
      body: { username: 'member_qa', password: 'MemberPass123!', displayName: '小读者', role: 'member' },
    });
    assert.equal(createRes.status, 201);
    memberId = createRes.data.user.id;

    const mLogin = await api('POST', '/api/auth/login', {
      body: { username: 'member_qa', password: 'MemberPass123!', deviceId: 'dev_m1', deviceType: 'tablet' },
    });
    assert.equal(mLogin.status, 200);
    memberToken = mLogin.data.token;

    const forbidden = await api('GET', '/api/admin/users', { token: memberToken });
    assert.equal(forbidden.status, 403);
  });

  it('serves series, paginated books, single book detail within payload budgets, and dict with context patch', async () => {
    const sRes = await api('GET', '/api/series', { token: memberToken });
    assert.equal(sRes.status, 200);
    assert.equal(sRes.data.series.length, 6);
    assert.ok(sRes.buf.length < 10 * 1024, `series payload ${sRes.buf.length}B should be < 10KB`);

    const bList = await api('GET', '/api/books?page=1&limit=24', { token: memberToken });
    assert.equal(bList.status, 200);
    assert.equal(bList.data.total, 438);
    assert.equal(bList.data.items.length, 24);
    assert.ok(bList.buf.length < 30 * 1024, `books list payload ${bList.buf.length}B should be < 30KB`);

    const bDetail = await api('GET', '/api/books/bird-kip-001', { token: memberToken });
    assert.equal(bDetail.status, 200);
    assert.equal(bDetail.data.book.hasDubTiming, true);
    assert.equal(bDetail.data.book.hasAnimTiming, true);
    assert.equal(bDetail.data.book.hasLearning, true);
    assert.ok(bDetail.buf.length < 60 * 1024, `book detail payload ${bDetail.buf.length}B should be < 60KB`);

    const sp055 = await api('GET', '/api/books/space-patrol-055', { token: memberToken });
    assert.equal(sp055.status, 200);
    assert.equal(sp055.data.book.hasLearning, true);
    assert.ok(sp055.data.book.printedCoverPath.endsWith('p001.webp'));

    const dPatch = await api('GET', '/api/dict/having?bookId=bird-kip-002&pageNo=3', { token: memberToken });
    assert.equal(dPatch.status, 200);
    assert.equal(dPatch.data.found, true);
    assert.equal(dPatch.data.contextPatch.phrase, 'having a neighbor');

    const dStem = await api('GET', '/api/dict/pilots', { token: memberToken });
    assert.equal(dStem.status, 200);
    assert.equal(dStem.data.found, true);
    assert.ok(['pilot', 'pilots'].includes(dStem.data.matchedWord));
    assert.ok(dStem.data.entry.zh.length > 0);

    // Search scopes: text (EN & ZH), number, title, all
    const sTextEn = await api('GET', '/api/books?q=fancy%20stick&scope=text', { token: memberToken });
    assert.equal(sTextEn.status, 200);
    assert.equal(sTextEn.data.scope, 'text');
    const bk005 = sTextEn.data.items.find((x: any) => x.id === 'bird-kip-005');
    assert.ok(bk005, 'should find bird-kip-005 by English dialogue');
    assert.equal(bk005.matchedLine?.pageNo, 6);
    assert.ok(bk005.matchedLine?.text.toLowerCase().includes('fancy stick'));

    const sTextZh = await api('GET', `/api/books?q=${encodeURIComponent('下雪停课')}&scope=text`, { token: memberToken });
    assert.equal(sTextZh.status, 200);
    assert.ok(sTextZh.data.items.some((x: any) => x.id === 'sam-lucky-004' && x.matchedLine?.pageNo === 4));

    const sTitleMiss = await api('GET', '/api/books?q=fancy%20stick&scope=title', { token: memberToken });
    assert.equal(sTitleMiss.status, 200);
    assert.equal(sTitleMiss.data.total, 0);

    const sNum = await api('GET', '/api/books?q=5&scope=number', { token: memberToken });
    assert.equal(sNum.status, 200);
    assert.equal(sNum.data.total, 6);
    assert.ok(sNum.data.items.every((x: any) => Number(x.number) === 5));
  });

  it('supports preferences, progress, favorites, notebooks, SM-2 review, and stats', async () => {
    const pref = await api('PUT', '/api/user/preferences', {
      token: memberToken,
      body: { theme: 'dark', layoutMode: 'spread', playbackRate: 1.25 },
    });
    assert.equal(pref.status, 200);
    assert.equal(pref.data.preferences.theme, 'dark');
    assert.equal(pref.data.preferences.playbackRate, 1.25);

    const prog = await api('PUT', '/api/user/progress/bird-kip-001', {
      token: memberToken,
      body: { lastPage: 5, lastTrack: 'anim', lastPositionSec: 42.5, completed: true, addDurationSec: 120 },
    });
    assert.equal(prog.status, 200);
    assert.equal(prog.data.progress.completed, true);
    assert.equal(prog.data.progress.totalDurationSec, 120);

    const fav = await api('POST', '/api/user/favorites/bird-kip-001', { token: memberToken });
    assert.equal(fav.status, 201);

    const me = await api('GET', '/api/auth/me', { token: memberToken });
    const nbId = me.data.defaultNotebookId;
    assert.ok(nbId > 0);

    const addItem = await api('POST', `/api/user/notebooks/${nbId}/items`, {
      token: memberToken,
      body: { word: 'neighbor', ipa: 'ˈneɪbər', zh: '邻居', bookId: 'bird-kip-002', pageNo: 3 },
    });
    assert.equal(addItem.status, 201);

    const due = await api('GET', '/api/user/review/due', { token: memberToken });
    assert.equal(due.status, 200);
    assert.ok(due.data.due.some((x: any) => x.word === 'neighbor'));

    const rev1 = await api('POST', '/api/user/review/submit', {
      token: memberToken,
      body: { word: 'neighbor', rating: 'good' },
    });
    assert.equal(rev1.status, 200);
    assert.equal(rev1.data.state.repetitions, 1);
    assert.equal(rev1.data.state.intervalDays, 1);

    const stats = await api('GET', '/api/user/stats', { token: memberToken });
    assert.equal(stats.status, 200);
    assert.equal(stats.data.stats.completedBooks, 1);
    assert.equal(stats.data.stats.vocabCount, 1);
    assert.equal(stats.data.stats.totalReviews, 1);
  });

  it('immediately revokes member tokens on device kick, password reset, and account disable', async () => {
    const kick = await api('DELETE', `/api/admin/users/${memberId}/devices/dev_m1`, { token: adminToken });
    assert.equal(kick.status, 200);
    const afterKick = await api('GET', '/api/auth/me', { token: memberToken });
    assert.equal(afterKick.status, 401);

    const relogin = await api('POST', '/api/auth/login', {
      body: { username: 'member_qa', password: 'MemberPass123!', deviceId: 'dev_m2', deviceType: 'phone' },
    });
    assert.equal(relogin.status, 200);
    const tok2 = relogin.data.token;

    const reset = await api('POST', `/api/admin/users/${memberId}/reset-password`, {
      token: adminToken,
      body: { newPassword: 'NewMemberPass456!' },
    });
    assert.equal(reset.status, 200);
    assert.equal((await api('GET', '/api/auth/me', { token: tok2 })).status, 401);

    const relogin2 = await api('POST', '/api/auth/login', {
      body: { username: 'member_qa', password: 'NewMemberPass456!', deviceId: 'dev_m3', deviceType: 'phone' },
    });
    assert.equal(relogin2.status, 200);
    assert.equal(relogin2.data.user.mustChangePassword, true);

    const disable = await api('PATCH', `/api/admin/users/${memberId}`, {
      token: adminToken,
      body: { status: 'disabled' },
    });
    assert.equal(disable.status, 200);
    assert.equal((await api('GET', '/api/auth/me', { token: relogin2.data.token })).status, 401);

    const logs = await api('GET', '/api/admin/audit-logs', { token: adminToken });
    assert.equal(logs.status, 200);
    assert.ok(logs.data.logs.length >= 4);
    assert.ok(logs.data.logs[0].ipAddress.length > 0);

    // Invite-code registration + required nickname/email + IP tracking + exhaustion & revoke lifecycle
    const invCreate = await api('POST', '/api/admin/invites', {
      token: adminToken,
      body: { note: 'QA 邀请', maxUses: 1, expiresInDays: 7 },
    });
    assert.equal(invCreate.status, 201);
    const invCode = invCreate.data.invite.code;

    const regNoNick = await api('POST', '/api/auth/register', {
      body: { inviteCode: invCode, username: 'invited_qa', email: 'qa@example.com', password: 'InvitedPass123!' },
    });
    assert.equal(regNoNick.status, 400);
    assert.equal(regNoNick.data.error.code, 'DISPLAY_NAME_REQUIRED');

    const regBadEmail = await api('POST', '/api/auth/register', {
      body: { inviteCode: invCode, username: 'invited_qa', displayName: '受邀用户', email: 'not-an-email', password: 'InvitedPass123!' },
    });
    assert.equal(regBadEmail.status, 400);
    assert.equal(regBadEmail.data.error.code, 'INVALID_EMAIL');

    const regOk = await api('POST', '/api/auth/register', {
      body: {
        inviteCode: invCode,
        username: 'invited_qa',
        displayName: '受邀用户',
        email: 'QA@Example.com',
        password: 'InvitedPass123!',
        deviceId: 'dev_inv_1',
        deviceType: 'phone',
      },
    });
    assert.equal(regOk.status, 201);
    assert.ok(regOk.data.token);
    assert.equal(regOk.data.user.role, 'member');
    assert.equal(regOk.data.user.email, 'qa@example.com');

    const regExhaust = await api('POST', '/api/auth/register', {
      body: { inviteCode: invCode, username: 'invited_qa2', displayName: '测试2', email: 'qa2@example.com', password: 'InvitedPass123!' },
    });
    assert.equal(regExhaust.status, 403);
    assert.equal(regExhaust.data.error.code, 'INVITE_EXHAUSTED');

    const usersAfter = await api('GET', '/api/admin/users?q=qa@example.com', { token: adminToken });
    assert.equal(usersAfter.status, 200);
    assert.equal(usersAfter.data.users.length, 1);
    assert.equal(usersAfter.data.users[0].email, 'qa@example.com');
    assert.equal(usersAfter.data.users[0].inviteCode, invCode);
    assert.equal(usersAfter.data.users[0].registeredIp, '127.0.0.1');
    assert.equal(usersAfter.data.users[0].lastLoginIp, '127.0.0.1');

    // Admin updates user email & displayName
    const invitedId = usersAfter.data.users[0].id;
    const patchEmail = await api('PATCH', `/api/admin/users/${invitedId}`, {
      token: adminToken,
      body: { displayName: '受邀用户新昵称', email: 'updated_qa@example.com' },
    });
    assert.equal(patchEmail.status, 200);
    assert.equal(patchEmail.data.user.email, 'updated_qa@example.com');
    assert.equal(patchEmail.data.user.displayName, '受邀用户新昵称');

    const inv2 = await api('POST', '/api/admin/invites', {
      token: adminToken,
      body: { note: '作废测试', maxUses: 3 },
    });
    assert.equal(inv2.status, 201);
    assert.equal((await api('DELETE', `/api/admin/invites/${inv2.data.invite.id}`, { token: adminToken })).status, 200);
    const regRevoked = await api('POST', '/api/auth/register', {
      body: { inviteCode: inv2.data.invite.code, username: 'invited_qa3', displayName: '测试3', email: 'qa3@example.com', password: 'InvitedPass123!' },
    });
    assert.equal(regRevoked.status, 403);
    assert.equal(regRevoked.data.error.code, 'INVITE_INVALID');

    const health = await api('GET', '/api/admin/content-health', { token: adminToken });
    assert.equal(health.status, 200);
    assert.equal(health.data.health.booksCount, 438);
    assert.equal(health.data.health.sampleMissingFiles, 0);
  });

  it('requires auth on /media and /course-media, serves Range 206 with Cookie/Bearer, and blocks traversal', async () => {
    const unauthMedia = await api('GET', '/media/bird-kip/audio/001.mp3');
    assert.equal(unauthMedia.status, 401);
    const unauthCourseMedia = await api('GET', '/course-media/test.webp');
    assert.equal(unauthCourseMedia.status, 401);

    const trav = await api('GET', '/media/..%2Fpackage.json', { token: adminToken });
    assert.equal(trav.status, 403);

    const badExt = await api('GET', '/media/bird-kip/audio/001.json', { token: adminToken });
    assert.equal(badExt.status, 403);

    const rangeRes = await api('GET', '/media/bird-kip/audio/001.mp3', {
      token: adminToken,
      headers: { Range: 'bytes=0-1023' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.buf.length, 1024);
    assert.equal(rangeRes.headers.get('accept-ranges'), 'bytes');
    assert.match(rangeRes.headers.get('content-range') || '', /^bytes 0-1023\/\d+$/);
    assert.match(rangeRes.headers.get('cache-control') || '', /^private,/);

    const cookieRes = await api('GET', '/media/bird-kip/audio/001.mp3', {
      headers: { Cookie: `lr_media_token=${encodeURIComponent(adminToken)}`, Range: 'bytes=0-63' },
    });
    assert.equal(cookieRes.status, 206);
    assert.equal(cookieRes.buf.length, 64);
  });
});
