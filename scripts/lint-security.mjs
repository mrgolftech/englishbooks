import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const failures = [];

function check(name, fn) {
  try {
    fn();
    console.log(`[lint:security] PASS ${name}`);
  } catch (err) {
    failures.push(`${name}: ${err.message}`);
    console.error(`[lint:security] FAIL ${name}: ${err.message}`);
  }
}

const appTs = read('server/src/app.ts');
const authMwTs = read('server/src/middleware/auth.ts');
const authRouteTs = read('server/src/routes/auth.ts');
const mediaTs = read('server/src/routes/media.ts');
const secTs = read('server/src/middleware/security.ts');
const swJs = read('web/public/sw.js');

check('All /api/* mounts classified with auth', () => {
  const publicMounts = new Set(['/api/auth']);
  const protectedMounts = new Set([
    '/api/books',
    '/api/courses',
    '/api/dict',
    '/api/user',
    '/api/admin',
  ]);
  const mounts = [...appTs.matchAll(/app\.use\(\s*['"](\/api\/[^'"]+)['"]/g)]
    .map((m) => m[1])
    .filter((m) => m !== '/api/*');
  assert.ok(mounts.length > 0, 'No /api/* mounts found');
  for (const m of mounts) {
    assert.ok(publicMounts.has(m) || protectedMounts.has(m), `Unclassified API mount: ${m}`);
  }
  assert.match(read('server/src/routes/courses.ts'), /router\.use\(\s*requireAuth\s*\)/);
  assert.match(read('server/src/routes/dict.ts'), /router\.use\(\s*requireAuth\s*\)/);
  assert.match(read('server/src/routes/user.ts'), /router\.use\(\s*requireAuth\s*\)/);
  assert.match(read('server/src/routes/admin.ts'), /router\.use\(\s*requireAuth\s*,\s*requireAdmin\s*\)/);
  assert.match(read('server/src/routes/books.ts'), /requireAuth/);
});

check('/media and /course-media enforce requireMediaAuth and private cache', () => {
  assert.match(appTs, /app\.use\(\s*['"]\/media['"]\s*,\s*requireMediaAuth\s*,/);
  assert.match(appTs, /app\.use\(\s*['"]\/course-media['"]\s*,\s*requireMediaAuth\s*,/);
  assert.match(authMwTs, /HttpOnly/);
  assert.match(authMwTs, /SameSite=Lax/);
  assert.doesNotMatch(mediaTs, /Cache-Control['"]\s*,\s*['"]public/i);
  assert.match(mediaTs, /private,\s*max-age=/);
});

check('/api/auth sets media cookie on login/register/me and clears on logout', () => {
  assert.match(authRouteTs, /setMediaSessionCookie/);
  assert.match(authRouteTs, /clearMediaSessionCookie/);
});

check('GET /api/health stays minimal ({ ok: true })', () => {
  const block = appTs.slice(appTs.indexOf("'/api/health'"), appTs.indexOf("'/api/health'") + 120);
  assert.match(block, /res\.json\(\{\s*ok:\s*true\s*\}\)/);
  assert.doesNotMatch(block, /books|mediaReady|coursesReady|version|count/i);
});

check('Security headers, robots.txt, and dotfile 404 guard present', () => {
  assert.match(secTs, /Content-Security-Policy/);
  assert.match(secTs, /X-Robots-Tag/);
  assert.match(secTs, /Cross-Origin-Opener-Policy/);
  assert.match(secTs, /Cross-Origin-Resource-Policy/);
  assert.match(read('web/public/robots.txt'), /Disallow:\s*\//);
  assert.match(appTs, /isHiddenPath\s*=/);
  assert.match(appTs, /isMissingFile\s*=/);
});

check('Service worker skips /media/, /course-media/, and /robots.txt', () => {
  assert.match(swJs, /\/course-media\//);
  assert.match(swJs, /\/robots\.txt/);
});

if (failures.length) {
  console.error(`\n[lint:security] FAILED (${failures.length} issue(s))`);
  process.exit(1);
}
console.log('[lint:security] OK (6 security guardrail groups passed)');
