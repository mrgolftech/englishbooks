import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
import { config } from '../config';
import { closeDb, getDb } from './connection';

export interface SeedResult {
  created: boolean;
  username: string;
  generatedPassword?: string;
}

export function ensureInitialAdmin(
  db: Database.Database,
  opts?: { username?: string; password?: string; displayName?: string }
): SeedResult {
  const existingAdmin = db
    .prepare("SELECT id, username FROM users WHERE role = 'admin' LIMIT 1")
    .get() as { id: number; username: string } | undefined;

  if (existingAdmin) {
    return { created: false, username: existingAdmin.username };
  }

  const username = (opts?.username || config.adminUsername || 'admin').trim();
  const displayName = (opts?.displayName || config.adminDisplayName || '管理员').trim();
  const rawPassword = (opts?.password || config.adminPassword || '').trim();
  const generatedPassword = rawPassword
    ? undefined
    : `Eb-${crypto.randomBytes(6).toString('base64url')}!`;
  const finalPassword = rawPassword || generatedPassword!;
  const passwordHash = bcrypt.hashSync(finalPassword, 10);

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO users (username, password_hash, display_name, role, status, must_change_password)
         VALUES (?, ?, ?, 'admin', 'active', ?)`
      )
      .run(username, passwordHash, displayName, generatedPassword ? 1 : 0);

    const userId = Number(info.lastInsertRowid);
    db.prepare('INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)').run(userId);
    db.prepare(
      "INSERT INTO notebooks (user_id, name, is_default) VALUES (?, '默认生词本', 1)"
    ).run(userId);
  });

  tx();
  return { created: true, username, generatedPassword };
}

if (require.main === module) {
  const db = getDb();
  try {
    const res = ensureInitialAdmin(db);
    if (res.created) {
      console.log(`[seed] Created initial admin account: ${res.username}`);
      if (res.generatedPassword) {
        console.log(`[seed] Generated one-time password: ${res.generatedPassword}`);
        console.log('[seed] Please log in and change this password immediately.');
      }
    } else {
      console.log(`[seed] Admin account already exists (${res.username}), skipped.`);
    }
  } finally {
    closeDb();
  }
}
