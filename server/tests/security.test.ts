import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import type Database from 'better-sqlite3';
import { createApp } from '../src/app';
import { config, isWeakJwtSecret } from '../src/config';
import { openDatabase } from '../src/db/connection';
import { ensureInitialAdmin } from '../src/db/seed';

let tmpDir = '';
let db: Database.Database;
let server: http.Server;
let baseUrl = '';
let adminToken = '';

async function req(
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

describe('EnglishBooks Security Regression Suite (H-1 ~ L-2)', () => {
  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-sec-'));
    const testDbPath = path.join(tmpDir, 'sec.db');
    fs.copyFileSync(config.dbPath, testDbPath);

    db = openDatabase(testDbPath);
    db.exec('DELETE FROM users;');
    ensureInitialAdmin(db, {
      username: 'sec_admin',
      password: 'SecAdminPassword123!',
      displayName: '安全测试管理员',
    });

    const app = createApp({
      db,
      mediaDir: config.mediaDir,
      serveWebDist: false,
      disableRateLimit: false,
      silentLogs: true,
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const login = await req('POST', '/api/auth/login', {
      body: { username: 'sec_admin', password: 'SecAdminPassword123!', deviceId: 'sec_dev_admin' },
    });
    assert.equal(login.status, 200);
    adminToken = login.data.token;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('H-1: rejects weak/default JWT_SECRET in production startup', () => {
    assert.equal(isWeakJwtSecret('change-this-to-a-long-random-secret-in-production'), true);
    assert.equal(isWeakJwtSecret('short-secret'), true);
    assert.equal(isWeakJwtSecret(crypto.randomBytes(48).toString('hex')), false);

    const distEntry = path.resolve(__dirname, '../dist/index.js');
    if (fs.existsSync(distEntry)) {
      const child = spawnSync(process.execPath, [distEntry], {
        env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'change-this-to-a-long-random-secret-in-production' },
        encoding: 'utf8',
      });
      assert.equal(child.status, 1);
      assert.match(child.stderr, /FATAL: Refusing to start/);
    }
  });

  it('H-2: prevents old JWT resurrection when re-logging in with the same device_id', async () => {
    const u = await req('POST', '/api/admin/users', {
      token: adminToken,
      body: { username: 'nonce_user', password: 'Password123!', mustChangePassword: false },
    });
    assert.equal(u.status, 201);
    const uid = u.data.user.id;

    const l1 = await req('POST', '/api/auth/login', {
      body: { username: 'nonce_user', password: 'Password123!', deviceId: 'same_browser_dev' },
    });
    assert.equal(l1.status, 200);
    const oldToken = l1.data.token;

    // Logout, then re-login on the EXACT same deviceId
    assert.equal((await req('POST', '/api/auth/logout', { token: oldToken })).status, 200);
    const l2 = await req('POST', '/api/auth/login', {
      body: { username: 'nonce_user', password: 'Password123!', deviceId: 'same_browser_dev' },
    });
    assert.equal(l2.status, 200);
    const newToken = l2.data.token;

    assert.equal((await req('GET', '/api/auth/me', { token: newToken })).status, 200);
    assert.equal((await req('GET', '/api/auth/me', { token: oldToken })).status, 401);

    // Admin kick single device, then re-login on same deviceId -> previous newToken must stay 401
    assert.equal((await req('DELETE', `/api/admin/users/${uid}/devices/same_browser_dev`, { token: adminToken })).status, 200);
    const l3 = await req('POST', '/api/auth/login', {
      body: { username: 'nonce_user', password: 'Password123!', deviceId: 'same_browser_dev' },
    });
    assert.equal(l3.status, 200);
    assert.equal((await req('GET', '/api/auth/me', { token: l3.data.token })).status, 200);
    assert.equal((await req('GET', '/api/auth/me', { token: newToken })).status, 401);
  });

  it('H-3: enforces must_change_password on backend APIs until password is changed', async () => {
    const u = await req('POST', '/api/admin/users', {
      token: adminToken,
      body: { username: 'force_pwd_user', password: 'InitPassword1!', mustChangePassword: true },
    });
    assert.equal(u.status, 201);

    const login = await req('POST', '/api/auth/login', {
      body: { username: 'force_pwd_user', password: 'InitPassword1!', deviceId: 'fp_dev_1' },
    });
    assert.equal(login.status, 200);
    const tok = login.data.token;

    // Allowed endpoints work
    assert.equal((await req('GET', '/api/auth/me', { token: tok })).status, 200);
    // Business endpoints blocked with 403 PASSWORD_CHANGE_REQUIRED
    const blockedBooks = await req('GET', '/api/books', { token: tok });
    assert.equal(blockedBooks.status, 403);
    assert.equal(blockedBooks.data.error.code, 'PASSWORD_CHANGE_REQUIRED');

    const blockedDict = await req('GET', '/api/dict/tree', { token: tok });
    assert.equal(blockedDict.status, 403);

    // Change password unlocks business APIs
    const ch = await req('PUT', '/api/auth/password', {
      token: tok,
      body: { currentPassword: 'InitPassword1!', newPassword: 'MyNewStrongPassword2!' },
    });
    assert.equal(ch.status, 200);
    const unlockedTok = ch.data.token;
    assert.equal((await req('GET', '/api/books?limit=1', { token: unlockedTok })).status, 200);
    // Old pre-change token is revoked
    assert.equal((await req('GET', '/api/auth/me', { token: tok })).status, 401);
  });

  it('M-2, M-3, M-4, M-5, L-1: validates headers, dict decode, RFC 7233 Range, input guards, LIKE escape, and alg none', async () => {
    // M-4: no X-Powered-By & strict CSP present
    const h = await req('GET', '/api/health');
    assert.equal(h.headers.get('x-powered-by'), null);
    assert.match(h.headers.get('content-security-policy') || '', /script-src 'self'/);

    // M-2: %25 returns 400 INVALID_WORD instead of 500
    const badWord = await req('GET', '/api/dict/%25', { token: adminToken });
    assert.equal(badWord.status, 400);
    assert.equal(badWord.data.error.code, 'INVALID_WORD');

    // M-3: RFC 7233 Range edge cases (authenticated)
    const emptyRange = await req('GET', '/media/bird-kip/audio/001.mp3', {
      token: adminToken,
      headers: { Range: 'bytes=-' },
    });
    assert.equal(emptyRange.status, 416);

    const suffixRange = await req('GET', '/media/bird-kip/audio/001.mp3', {
      token: adminToken,
      headers: { Range: 'bytes=-100' },
    });
    assert.equal(suffixRange.status, 206);
    assert.equal(suffixRange.buf.length, 100);
    const cr = suffixRange.headers.get('content-range') || '';
    const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cr);
    assert.ok(m);
    assert.equal(Number(m[2]), Number(m[3]) - 1);
    assert.equal(Number(m[2]) - Number(m[1]) + 1, 100);

    // M-5: invalid bookId -> 404, invalid admin ID -> 400, missing device kick -> 404 & no audit log, LIKE escape
    const me = await req('GET', '/api/auth/me', { token: adminToken });
    const badBookItem = await req('POST', `/api/user/notebooks/${me.data.defaultNotebookId}/items`, {
      token: adminToken,
      body: { word: 'testword', bookId: 'no-such-book-id' },
    });
    assert.equal(badBookItem.status, 404);
    assert.equal(badBookItem.data.error.code, 'BOOK_NOT_FOUND');

    assert.equal((await req('PATCH', '/api/admin/users/abc', { token: adminToken, body: { status: 'disabled' } })).status, 400);
    const logsBefore = (await req('GET', '/api/admin/audit-logs?limit=100', { token: adminToken })).data.logs.length;
    const ghostKick = await req('DELETE', '/api/admin/users/1/devices/nonexistent_dev', { token: adminToken });
    assert.equal(ghostKick.status, 404);
    const logsAfter = (await req('GET', '/api/admin/audit-logs?limit=100', { token: adminToken })).data.logs.length;
    assert.equal(logsAfter, logsBefore);

    const pctSearch = await req('GET', '/api/books?q=%25', { token: adminToken });
    assert.equal(pctSearch.status, 200);
    assert.equal(pctSearch.data.total, 0);

    // L-1: unsigned alg:none JWT rejected
    const fakeHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const fakeBody = Buffer.from(JSON.stringify({ sub: 1, role: 'admin', tv: 1, did: 'sec_dev_admin', jti: 'x' })).toString('base64url');
    assert.equal((await req('GET', '/api/auth/me', { token: `${fakeHeader}.${fakeBody}.` })).status, 401);
  });

  it('M-5: rate-limits PUT /api/auth/password after repeated failed attempts', async () => {
    let hit429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await req('PUT', '/api/auth/password', {
        token: adminToken,
        body: { currentPassword: 'wrong-password', newPassword: 'AnotherPassword1!' },
      });
      if (r.status === 429) {
        hit429 = true;
        break;
      }
      assert.equal(r.status, 400);
    }
    assert.equal(hit429, true);
  });

  it('Device Limit (default 3, LRU): evicts least-recently-seen device and enforces admin per-user cap', async () => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const u = await req('POST', '/api/admin/users', {
      token: adminToken,
      body: { username: 'lru_user', password: 'LruPassword1!', mustChangePassword: false },
    });
    assert.equal(u.status, 201);
    const uid = u.data.user.id;
    assert.equal(u.data.user.effectiveMaxDevices, 3);

    const l1 = await req('POST', '/api/auth/login', {
      body: { username: 'lru_user', password: 'LruPassword1!', deviceId: 'dev_1' },
    });
    await sleep(20);
    const l2 = await req('POST', '/api/auth/login', {
      body: { username: 'lru_user', password: 'LruPassword1!', deviceId: 'dev_2' },
    });
    await sleep(20);
    const l3 = await req('POST', '/api/auth/login', {
      body: { username: 'lru_user', password: 'LruPassword1!', deviceId: 'dev_3' },
    });
    assert.equal(l1.data.evictedDevices, 0);
    assert.equal(l2.data.evictedDevices, 0);
    assert.equal(l3.data.evictedDevices, 0);

    // Refresh dev_1 so dev_2 becomes the least-recently-seen device (LRU != FIFO)
    await sleep(20);
    assert.equal((await req('GET', '/api/auth/me', { token: l1.data.token })).status, 200);
    await sleep(20);

    // 4th device logs in -> must evict dev_2 (LRU), keeping dev_1, dev_3, dev_4
    const l4 = await req('POST', '/api/auth/login', {
      body: { username: 'lru_user', password: 'LruPassword1!', deviceId: 'dev_4' },
    });
    assert.equal(l4.status, 200);
    assert.equal(l4.data.maxDevices, 3);
    assert.equal(l4.data.evictedDevices, 1);

    assert.equal((await req('GET', '/api/auth/me', { token: l1.data.token })).status, 200);
    assert.equal((await req('GET', '/api/auth/me', { token: l2.data.token })).status, 401);
    assert.equal((await req('GET', '/api/auth/me', { token: l3.data.token })).status, 200);
    assert.equal((await req('GET', '/api/auth/me', { token: l4.data.token })).status, 200);

    // Admin lowers per-user limit to 2 -> immediately evicts 1 more LRU device (dev_3)
    const patch = await req('PATCH', `/api/admin/users/${uid}`, {
      token: adminToken,
      body: { maxDevices: 2 },
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.data.evictedDevices, 1);

    const devList = await req('GET', '/api/user/devices', { token: l4.data.token });
    assert.equal(devList.status, 200);
    assert.equal(devList.data.maxDevices, 2);
    assert.equal(devList.data.devices.length, 2);
  });

  it('rate-limits /api/auth/register by IP and flags multi-IP sharing in admin users', async () => {
    // Trigger register IP rate limit (max 10 per 15m)
    let hit429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await req('POST', '/api/auth/register', {
        body: { inviteCode: 'FAKE-CODE-1234', username: `brute_${i}`, password: 'Password123!' },
      });
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true, 'Expected 429 on /api/auth/register brute attempts');

    // Verify multi-IP activeIpCount tracking & audit IP logging
    const adminRow = db.prepare("SELECT id FROM users WHERE username = 'sec_admin'").get() as { id: number };
    db.prepare(
      `INSERT INTO devices (user_id, device_id, device_name, device_type, ip_address, session_nonce, revoked_at, last_seen_at)
       VALUES (?, 'dev_ip_a', 'Phone A', 'phone', '203.0.113.10', 'n1', NULL, strftime('%Y-%m-%d %H:%M:%f', 'now')),
              (?, 'dev_ip_b', 'Tablet B', 'tablet', '198.51.100.20', 'n2', NULL, strftime('%Y-%m-%d %H:%M:%f', 'now'))`
    ).run(adminRow.id, adminRow.id);

    const us = await req('GET', '/api/admin/users?q=203.0.113.10', { token: adminToken });
    assert.equal(us.status, 200);
    assert.equal(us.data.users.length, 1);
    assert.ok(us.data.users[0].activeIpCount >= 2);
    assert.ok(us.data.users[0].activeIps.includes('203.0.113.10'));
    assert.ok(us.data.users[0].activeIps.includes('198.51.100.20'));

    const logs = await req('GET', '/api/admin/audit-logs?limit=10', { token: adminToken });
    assert.equal(logs.status, 200);
    assert.ok(logs.data.logs.some((l: any) => l.ipAddress === '127.0.0.1'));
  });

  it('serves robots.txt, adds noindex/COOP/CORP headers, and returns 404 for dotfiles and missing static assets', async () => {
    const fakeDist = path.join(tmpDir, 'web-dist');
    fs.mkdirSync(path.join(fakeDist, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(fakeDist, 'index.html'), '<!doctype html><html><body>SPA</body></html>');
    fs.copyFileSync(path.resolve(__dirname, '../../web/public/robots.txt'), path.join(fakeDist, 'robots.txt'));

    const spaApp = createApp({
      db,
      mediaDir: config.mediaDir,
      webDistDir: fakeDist,
      serveWebDist: true,
      disableRateLimit: true,
      silentLogs: true,
    });
    const spaServer = await new Promise<http.Server>((resolve) => {
      const s = spaApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const port = (spaServer.address() as { port: number }).port;
      const get = (p: string) => fetch(`http://127.0.0.1:${port}${p}`);

      const rootRes = await get('/courses');
      assert.equal(rootRes.status, 200);
      assert.equal(rootRes.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal(rootRes.headers.get('cross-origin-opener-policy'), 'same-origin');
      assert.equal(rootRes.headers.get('cross-origin-resource-policy'), 'same-origin');

      const robotsRes = await get('/robots.txt');
      assert.equal(robotsRes.status, 200);
      assert.match(robotsRes.headers.get('content-type') || '', /text\/plain/i);
      assert.match(await robotsRes.text(), /Disallow:\s*\//);

      for (const p of ['/sitemap.xml', '/.well-known/security.txt', '/.git/HEAD', '/.env', '/assets/missing.js']) {
        const r = await get(p);
        assert.equal(r.status, 404, `Expected 404 for ${p}, got ${r.status}`);
      }
    } finally {
      await new Promise<void>((resolve) => spaServer.close(() => resolve()));
    }
  });
});
