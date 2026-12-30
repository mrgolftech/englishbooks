import type Database from 'better-sqlite3';

const CONTENT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS series (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  level_tag TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  book_count INTEGER NOT NULL DEFAULT 0,
  cover_path TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  series_slug TEXT NOT NULL REFERENCES series(slug) ON DELETE CASCADE,
  number TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  mission TEXT NOT NULL DEFAULT '',
  cover_path TEXT NOT NULL DEFAULT '',
  printed_cover_path TEXT NOT NULL DEFAULT '',
  front_path TEXT NOT NULL DEFAULT '',
  back_path TEXT NOT NULL DEFAULT '',
  cover_layout TEXT NOT NULL DEFAULT 'standard',
  dub_audio_path TEXT NOT NULL DEFAULT '',
  dub_audio_source TEXT NOT NULL DEFAULT '',
  anim_audio_path TEXT NOT NULL DEFAULT '',
  anim_srt_path TEXT NOT NULL DEFAULT '',
  page_count INTEGER NOT NULL DEFAULT 0,
  has_dub_timing INTEGER NOT NULL DEFAULT 0,
  has_anim_timing INTEGER NOT NULL DEFAULT 0,
  has_learning INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_books_series_sort ON books(series_slug, sort_order);

CREATE TABLE IF NOT EXISTS book_pages (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  page_no INTEGER NOT NULL,
  image_path TEXT NOT NULL DEFAULT '',
  text_en TEXT NOT NULL DEFAULT '',
  text_zh TEXT NOT NULL DEFAULT '',
  dub_start REAL,
  dub_end REAL,
  anim_start REAL,
  anim_end REAL,
  is_silent INTEGER NOT NULL DEFAULT 0,
  vocab_json TEXT NOT NULL DEFAULT '[]',
  sentence_json TEXT NOT NULL DEFAULT 'null',
  PRIMARY KEY (book_id, page_no)
);

CREATE TABLE IF NOT EXISTS book_anim_captions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  start_sec REAL NOT NULL,
  end_sec REAL NOT NULL,
  text TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_book_anim_captions_book ON book_anim_captions(book_id, seq);

CREATE TABLE IF NOT EXISTS dict_entries (
  word TEXT PRIMARY KEY,
  head TEXT NOT NULL,
  ipa_json TEXT NOT NULL DEFAULT '[]',
  zh_json TEXT NOT NULL DEFAULT '[]',
  audio_path TEXT NOT NULL DEFAULT '',
  audio_kind TEXT NOT NULL DEFAULT '',
  clip_audio_path TEXT NOT NULL DEFAULT '',
  clip_start REAL,
  clip_end REAL
);

CREATE TABLE IF NOT EXISTS dict_context_patches (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  page_no INTEGER NOT NULL,
  word TEXT NOT NULL,
  phrase TEXT NOT NULL DEFAULT '',
  zh TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (book_id, page_no, word)
);

CREATE TABLE IF NOT EXISTS book_word_clips (
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  page_no INTEGER NOT NULL,
  word TEXT NOT NULL,
  audio_path TEXT NOT NULL,
  start_sec REAL NOT NULL,
  end_sec REAL NOT NULL,
  PRIMARY KEY (book_id, page_no, word)
);
`;

const USER_AND_LEARNING_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  token_version INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  max_devices INTEGER,
  invite_code_id INTEGER REFERENCES invite_codes(id) ON DELETE SET NULL,
  registered_ip TEXT NOT NULL DEFAULT '',
  last_login_ip TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  device_name TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT 'desktop' CHECK (device_type IN ('phone', 'tablet', 'desktop')),
  user_agent TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  session_nonce TEXT NOT NULL DEFAULT '',
  revoked_at TEXT,
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, device_id)
);
CREATE INDEX IF NOT EXISTS idx_devices_user ON devices(user_id);

CREATE TABLE IF NOT EXISTS invite_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  note TEXT NOT NULL DEFAULT '',
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  revoked_at TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_invite_codes_created ON invite_codes(created_at DESC);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON admin_audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'system')),
  layout_mode TEXT NOT NULL DEFAULT 'auto' CHECK (layout_mode IN ('auto', 'single', 'spread')),
  caption_mode TEXT NOT NULL DEFAULT 'bilingual' CHECK (caption_mode IN ('bilingual', 'en', 'off')),
  default_track TEXT NOT NULL DEFAULT 'dub' CHECK (default_track IN ('dub', 'anim')),
  playback_rate REAL NOT NULL DEFAULT 1.0,
  auto_turn_page INTEGER NOT NULL DEFAULT 1,
  cover_style TEXT NOT NULL DEFAULT 'flat' CHECK (cover_style IN ('flat', 'printed')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reading_progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  last_page INTEGER NOT NULL DEFAULT 0,
  last_track TEXT NOT NULL DEFAULT 'dub' CHECK (last_track IN ('dub', 'anim')),
  last_position_sec REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  read_count INTEGER NOT NULL DEFAULT 1,
  total_duration_sec INTEGER NOT NULL DEFAULT 0,
  last_read_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, book_id)
);
CREATE INDEX IF NOT EXISTS idx_reading_progress_recent ON reading_progress(user_id, last_read_at DESC);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS notebooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notebooks_user ON notebooks(user_id);

CREATE TABLE IF NOT EXISTS notebook_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  notebook_id INTEGER NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
  word TEXT NOT NULL COLLATE NOCASE,
  ipa TEXT NOT NULL DEFAULT '',
  zh TEXT NOT NULL DEFAULT '',
  book_id TEXT REFERENCES books(id) ON DELETE SET NULL,
  page_no INTEGER,
  context_sentence TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (notebook_id, word)
);
CREATE INDEX IF NOT EXISTS idx_notebook_items_nb ON notebook_items(notebook_id, created_at DESC);

CREATE TABLE IF NOT EXISTS review_states (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  word TEXT NOT NULL COLLATE NOCASE,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  next_review_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_reviewed_at TEXT,
  PRIMARY KEY (user_id, word)
);
CREATE INDEX IF NOT EXISTS idx_review_states_due ON review_states(user_id, next_review_at);

CREATE TABLE IF NOT EXISTS review_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  word TEXT NOT NULL COLLATE NOCASE,
  rating TEXT NOT NULL CHECK (rating IN ('again', 'hard', 'good', 'easy')),
  reviewed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_review_logs_user_date ON review_logs(user_id, reviewed_at DESC);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL DEFAULT 'null',
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS course_progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL,
  media_id TEXT NOT NULL,
  collection_slug TEXT NOT NULL DEFAULT '',
  last_mode TEXT NOT NULL DEFAULT 'read',
  last_page INTEGER NOT NULL DEFAULT 0,
  last_position_sec REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  study_count INTEGER NOT NULL DEFAULT 1,
  total_duration_sec INTEGER NOT NULL DEFAULT 0,
  best_exam_score INTEGER,
  last_exam_at TEXT,
  last_studied_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, lesson_id)
);
CREATE INDEX IF NOT EXISTS idx_course_progress_recent ON course_progress(user_id, last_studied_at DESC);
CREATE INDEX IF NOT EXISTS idx_course_progress_media ON course_progress(user_id, media_id);

CREATE TABLE IF NOT EXISTS course_favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('collection', 'book', 'lesson')),
  target_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, target_type, target_id)
);
`;

export function applySchema(db: Database.Database): void {
  db.exec(CONTENT_SCHEMA_SQL);
  db.exec(USER_AND_LEARNING_SCHEMA_SQL);
  const nbCols = db.pragma('table_info(notebook_items)') as Array<{ name: string }>;
  if (!nbCols.some((c) => c.name === 'course_media_id')) {
    db.exec("ALTER TABLE notebook_items ADD COLUMN course_media_id TEXT NOT NULL DEFAULT ''");
  }
  if (!nbCols.some((c) => c.name === 'course_lesson_id')) {
    db.exec("ALTER TABLE notebook_items ADD COLUMN course_lesson_id TEXT NOT NULL DEFAULT ''");
  }
  const deviceCols = db.pragma('table_info(devices)') as Array<{ name: string }>;
  if (!deviceCols.some((c) => c.name === 'session_nonce')) {
    db.exec("ALTER TABLE devices ADD COLUMN session_nonce TEXT NOT NULL DEFAULT ''");
  }
  const userCols = db.pragma('table_info(users)') as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'max_devices')) {
    db.exec('ALTER TABLE users ADD COLUMN max_devices INTEGER');
  }
  if (!userCols.some((c) => c.name === 'invite_code_id')) {
    db.exec('ALTER TABLE users ADD COLUMN invite_code_id INTEGER REFERENCES invite_codes(id) ON DELETE SET NULL');
  }
  if (!userCols.some((c) => c.name === 'registered_ip')) {
    db.exec("ALTER TABLE users ADD COLUMN registered_ip TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.some((c) => c.name === 'last_login_ip')) {
    db.exec("ALTER TABLE users ADD COLUMN last_login_ip TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.some((c) => c.name === 'email')) {
    db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''");
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email))');
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_invite_code ON users(invite_code_id)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_course_progress_collection ON course_progress(user_id, collection_slug, media_id)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_devices_user_active ON devices(user_id, revoked_at, last_seen_at DESC)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_favorites_user_created ON favorites(user_id, created_at DESC)');
  const auditCols = db.pragma('table_info(admin_audit_logs)') as Array<{ name: string }>;
  if (!auditCols.some((c) => c.name === 'ip_address')) {
    db.exec("ALTER TABLE admin_audit_logs ADD COLUMN ip_address TEXT NOT NULL DEFAULT ''");
  }
}
