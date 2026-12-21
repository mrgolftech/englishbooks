import fs from 'fs';
import path from 'path';
import { config } from '../server/src/config';
import { closeDb, getDb } from '../server/src/db/connection';
import { ensureInitialAdmin } from '../server/src/db/seed';
import { collectReferencedMediaPaths } from './archive-media';

const FORBIDDEN_EXTS = new Set(['.py', '.log', '.err', '.json', '.js', '.txt', '.md']);

function walkFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    console.error(`[FAIL] ${message}`);
    process.exit(1);
  }
  console.log(`[PASS] ${message}`);
}

function verifyPhase1(): void {
  const expectedMedia = collectReferencedMediaPaths(config.sourceBooksDir);
  const actualFiles = walkFiles(config.mediaDir);
  const forbidden = actualFiles.filter((f) => {
    const rel = path.relative(config.mediaDir, f).replace(/\\/g, '/');
    return rel.includes('_qa/') || FORBIDDEN_EXTS.has(path.extname(f).toLowerCase());
  });

  assert(expectedMedia.length === 10135, `Expected media manifest count = ${expectedMedia.length} (target 10135)`);
  assert(actualFiles.length === expectedMedia.length, `Archived media count = ${actualFiles.length} matches manifest`);
  assert(forbidden.length === 0, `Zero forbidden build/QA files in media/ (found ${forbidden.length})`);

  const db = getDb(config.dbPath);
  const c = (sql: string) => (db.prepare(sql).get() as { c: number }).c;

  assert(c('SELECT COUNT(*) as c FROM series') === 6, 'series count = 6');
  assert(c('SELECT COUNT(*) as c FROM books') === 438, 'books count = 438');
  assert(c('SELECT COUNT(*) as c FROM book_pages') === 4345, 'book_pages count = 4345');
  assert(c('SELECT COUNT(*) as c FROM book_pages WHERE is_silent = 1') === 32, 'silent pages count = 32');
  assert(c('SELECT COUNT(*) as c FROM dict_entries') >= 3000, `dict_entries count = ${c('SELECT COUNT(*) as c FROM dict_entries')} (>= 3000)`);
  assert(c('SELECT COUNT(*) as c FROM dict_context_patches') === 60, 'dict_context_patches count = 60');
  assert(
    c("SELECT COUNT(*) as c FROM dict_entries WHERE instr(zh_json, char(13)) > 0 OR instr(ipa_json, char(13)) > 0") === 0,
    'Zero CR (\\r) dirty entries in dict_entries'
  );

  // Verify every single media path stored in DB exists physically under media/
  const mediaPaths = new Set<string>();
  const add = (p?: string | null) => { if (p && p.trim()) mediaPaths.add(p.trim()); };
  for (const row of db.prepare('SELECT cover_path, printed_cover_path, front_path, back_path, dub_audio_path, anim_audio_path, anim_srt_path FROM books').all() as any[]) {
    add(row.cover_path); add(row.printed_cover_path); add(row.front_path); add(row.back_path);
    add(row.dub_audio_path); add(row.anim_audio_path); add(row.anim_srt_path);
  }
  for (const row of db.prepare('SELECT image_path FROM book_pages').all() as any[]) add(row.image_path);
  for (const row of db.prepare('SELECT audio_path, clip_audio_path FROM dict_entries').all() as any[]) {
    add(row.audio_path); add(row.clip_audio_path);
  }
  for (const row of db.prepare('SELECT DISTINCT audio_path FROM book_word_clips').all() as any[]) add(row.audio_path);

  const missingInMedia: string[] = [];
  for (const rel of mediaPaths) {
    if (!fs.existsSync(path.join(config.mediaDir, rel))) missingInMedia.push(rel);
  }
  assert(missingInMedia.length === 0, `All ${mediaPaths.size} unique DB media paths exist physically in media/`);

  // Verify admin seed idempotency
  const seed1 = ensureInitialAdmin(db);
  const seed2 = ensureInitialAdmin(db);
  assert(seed2.created === false, `Admin seed is idempotent (admin=${seed1.username})`);
  assert(c("SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND status = 'active'") >= 1, 'Active admin user exists');

  const fkIssues = db.pragma('foreign_key_check') as unknown[];
  assert(fkIssues.length === 0, 'SQLite foreign_key_check passed with 0 violations');

  closeDb();
  console.log('\n=== PHASE 1 VERIFICATION PASSED ===');
}

verifyPhase1();
