import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { openDatabase } = require(path.join(root, 'server/dist/db/connection'));
const { ensureInitialAdmin } = require(path.join(root, 'server/dist/db/seed'));
const { createApp } = require(path.join(root, 'server/dist/app'));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-sec-ci-'));
const dbPath = path.join(tmp, 'ci.db');
const mediaDir = path.join(tmp, 'media');
const courseMediaDir = path.join(tmp, 'course-media');
const webDir = path.join(tmp, 'web');

fs.mkdirSync(path.join(mediaDir, 'sample'), { recursive: true });
fs.mkdirSync(courseMediaDir, { recursive: true });
fs.mkdirSync(webDir, { recursive: true });
fs.writeFileSync(path.join(mediaDir, 'sample', 'p001.webp'), Buffer.from('RIFF0000WEBP'));
fs.writeFileSync(path.join(courseMediaDir, 'test.mp3'), Buffer.from('0123456789abcdef'));
fs.writeFileSync(path.join(webDir, 'index.html'), '<!doctype html><html><body>ok</body></html>');
fs.writeFileSync(path.join(webDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

const db = openDatabase(dbPath);
ensureInitialAdmin(db, {
  username: 'ci_admin',
  password: 'CiAdminPassword123!',
  displayName: 'CI Admin',
});

const app = createApp({
  db,
  coursesDb: null,
  mediaDir,
  courseMediaDir,
  webDistDir: webDir,
  serveWebDist: true,
  disableRateLimit: false,
  silentLogs: true,
});

const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    console.log(`[security:http] PASS ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err.message}`);
    console.error(`[security:http] FAIL ${name}: ${err.message}`);
  }
}

try {
  await check('GET /api/health returns minimal {ok:true} and security headers', async () => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.ok(res.headers.get('content-security-policy'));
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(res.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
  });

  await check('GET /robots.txt returns 200 and dotfiles/missing assets return 404', async () => {
    const rb = await fetch(`${base}/robots.txt`);
    assert.equal(rb.status, 200);
    assert.match(await rb.text(), /Disallow:\s*\//);
    for (const p of ['/.env', '/.git/HEAD', '/.well-known/security.txt', '/sitemap.xml', '/assets/missing.js']) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 404, `${p} returned ${r.status}`);
    }
  });

  await check('Unauthenticated API and media requests return 401', async () => {
    const paths = [
      '/api/series',
      '/api/books',
      '/api/courses/overview',
      '/api/dict/apple',
      '/api/user/stats',
      '/api/user/notebooks',
      '/api/admin/overview',
      '/media/sample/p001.webp',
      '/media/animation-audio/sample/001.srt',
      '/course-media/test.mp3',
    ];
    for (const p of paths) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 401, `${p} returned ${r.status}`);
    }
  });

  await check('Media cookie lifecycle: login -> Range 206 -> /me refresh -> logout revoke -> traversal 403', async () => {
    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ci_admin', password: 'CiAdminPassword123!', deviceId: 'ci_dev_1' }),
    });
    assert.equal(login.status, 200);
    const setCookie = login.headers.get('set-cookie') || '';
    assert.match(setCookie, /lr_media_token=.*HttpOnly.*SameSite=Lax/i);
    const cookie = setCookie.split(';')[0];
    const { token } = await login.json();

    const img = await fetch(`${base}/media/sample/p001.webp`, { headers: { Cookie: cookie } });
    assert.equal(img.status, 200);
    assert.match(img.headers.get('cache-control') || '', /private/i);

    const rng = await fetch(`${base}/course-media/test.mp3`, {
      headers: { Cookie: cookie, Range: 'bytes=0-3' },
    });
    assert.equal(rng.status, 206);

    const me = await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(me.status, 200);
    assert.match(me.headers.get('set-cookie') || '', /lr_media_token=/);

    const trav = await fetch(`${base}/media/..%2Fpackage.json`, { headers: { Cookie: cookie } });
    assert.equal(trav.status, 403);

    const out = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(out.status, 200);
    assert.match(out.headers.get('set-cookie') || '', /Max-Age=0/i);

    const after = await fetch(`${base}/media/sample/p001.webp`, { headers: { Cookie: cookie } });
    assert.equal(after.status, 401);
  });
} finally {
  await new Promise((r) => server.close(r));
  db.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\n[security:http] FAILED (${failures.length})`);
  process.exit(1);
}
console.log('[security:http] OK (all HTTP security checks passed)');
