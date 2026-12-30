import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

export const COURSES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS course_sections (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  loop_tag TEXT NOT NULL DEFAULT 'read',
  sort_order INTEGER NOT NULL DEFAULT 0,
  collection_count INTEGER NOT NULL DEFAULT 0,
  book_count INTEGER NOT NULL DEFAULT 0,
  lesson_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS course_collections (
  slug TEXT PRIMARY KEY,
  section_slug TEXT NOT NULL REFERENCES course_sections(slug) ON DELETE CASCADE,
  dataset_view TEXT NOT NULL DEFAULT 'preschool',
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'core',
  age_tracks_json TEXT NOT NULL DEFAULT '[]',
  skills_json TEXT NOT NULL DEFAULT '[]',
  step_label TEXT NOT NULL DEFAULT '',
  cover_local TEXT NOT NULL DEFAULT '',
  cover_cdn TEXT NOT NULL DEFAULT '',
  book_count INTEGER NOT NULL DEFAULT 0,
  lesson_count INTEGER NOT NULL DEFAULT 0,
  video_count INTEGER NOT NULL DEFAULT 0,
  point_read_count INTEGER NOT NULL DEFAULT 0,
  dubbing_count INTEGER NOT NULL DEFAULT 0,
  exam_count INTEGER NOT NULL DEFAULT 0,
  single_media_id TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_collections_section ON course_collections(section_slug, sort_order);

CREATE TABLE IF NOT EXISTS course_books (
  media_id TEXT PRIMARY KEY,
  collection_slug TEXT NOT NULL REFERENCES course_collections(slug) ON DELETE CASCADE,
  section_slug TEXT NOT NULL,
  dataset_view TEXT NOT NULL DEFAULT 'preschool',
  phase_id TEXT NOT NULL DEFAULT '',
  stage_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  skills_json TEXT NOT NULL DEFAULT '[]',
  promo_highlight TEXT NOT NULL DEFAULT '',
  daily_usage TEXT NOT NULL DEFAULT '',
  cover_local TEXT NOT NULL DEFAULT '',
  cover_cdn TEXT NOT NULL DEFAULT '',
  chapter_count INTEGER NOT NULL DEFAULT 0,
  lesson_count INTEGER NOT NULL DEFAULT 0,
  video_count INTEGER NOT NULL DEFAULT 0,
  audio_count INTEGER NOT NULL DEFAULT 0,
  point_read_count INTEGER NOT NULL DEFAULT 0,
  dubbing_count INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  exam_count INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_course_books_collection ON course_books(collection_slug, sort_order);

CREATE TABLE IF NOT EXISTS course_chapters (
  media_id TEXT NOT NULL REFERENCES course_books(media_id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  lesson_count INTEGER NOT NULL DEFAULT 0,
  linked_series_slug TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (media_id, chapter_id)
);
CREATE INDEX IF NOT EXISTS idx_course_chapters_book ON course_chapters(media_id, seq);
`;

const COURSES_DETAIL_SQL = `
CREATE TABLE IF NOT EXISTS course_lessons (
  lesson_id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL REFERENCES course_books(media_id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL DEFAULT '',
  seq INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL,
  book_type TEXT NOT NULL DEFAULT 'book',
  audio_sec REAL NOT NULL DEFAULT 0,
  video_sec REAL NOT NULL DEFAULT 0,
  snapshot_local TEXT NOT NULL DEFAULT '',
  snapshot_cdn TEXT NOT NULL DEFAULT '',
  audio_local TEXT NOT NULL DEFAULT '',
  audio_cdn TEXT NOT NULL DEFAULT '',
  video_local TEXT NOT NULL DEFAULT '',
  video_cdn TEXT NOT NULL DEFAULT '',
  bg_audio_local TEXT NOT NULL DEFAULT '',
  bg_audio_cdn TEXT NOT NULL DEFAULT '',
  has_video INTEGER NOT NULL DEFAULT 0,
  has_audio INTEGER NOT NULL DEFAULT 0,
  has_bg_audio INTEGER NOT NULL DEFAULT 0,
  has_pages INTEGER NOT NULL DEFAULT 0,
  has_point_reads INTEGER NOT NULL DEFAULT 0,
  has_srt INTEGER NOT NULL DEFAULT 0,
  has_exam INTEGER NOT NULL DEFAULT 0,
  page_count INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  exam_question_count INTEGER NOT NULL DEFAULT 0,
  linked_book_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_course_lessons_book ON course_lessons(media_id, seq);
CREATE INDEX IF NOT EXISTS idx_course_lessons_chapter ON course_lessons(media_id, chapter_id, seq);
CREATE INDEX IF NOT EXISTS idx_course_lessons_linked ON course_lessons(linked_book_id);

CREATE TABLE IF NOT EXISTS course_lesson_payloads (
  lesson_id TEXT PRIMARY KEY REFERENCES course_lessons(lesson_id) ON DELETE CASCADE,
  pages_json TEXT NOT NULL DEFAULT '[]',
  srt_json TEXT NOT NULL DEFAULT '[]',
  dubbing_json TEXT NOT NULL DEFAULT '[]',
  words_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS course_exams (
  lesson_id TEXT PRIMARY KEY REFERENCES course_lessons(lesson_id) ON DELETE CASCADE,
  exam_code TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  question_count INTEGER NOT NULL DEFAULT 0,
  extra_count INTEGER NOT NULL DEFAULT 0,
  primary_json TEXT NOT NULL DEFAULT 'null',
  extra_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS course_words_dict (
  word TEXT PRIMARY KEY,
  head TEXT NOT NULL,
  phonetic TEXT NOT NULL DEFAULT '',
  chinese TEXT NOT NULL DEFAULT '',
  sample TEXT NOT NULL DEFAULT '',
  sample_cn TEXT NOT NULL DEFAULT '',
  phonics_json TEXT NOT NULL DEFAULT '[]',
  audio_local TEXT NOT NULL DEFAULT '',
  audio_cdn TEXT NOT NULL DEFAULT '',
  sample_audio_local TEXT NOT NULL DEFAULT '',
  sample_audio_cdn TEXT NOT NULL DEFAULT '',
  picture_local TEXT NOT NULL DEFAULT '',
  picture_cdn TEXT NOT NULL DEFAULT ''
);

CREATE VIRTUAL TABLE IF NOT EXISTS course_search_fts USING fts5(
  lesson_id UNINDEXED,
  media_id UNINDEXED,
  collection_slug UNINDEXED,
  section_slug UNINDEXED,
  book_title,
  lesson_title,
  text_content,
  tokenize = 'unicode61'
);
`;

export function applyCoursesSchema(db: Database.Database): void {
  db.exec(COURSES_SCHEMA_SQL);
  db.exec(COURSES_DETAIL_SQL);
}

let cachedCoursesDb: Database.Database | null = null;
let cachedCoursesPath: string | null = null;

export function openCoursesDatabase(dbPath: string, readonly = true): Database.Database | null {
  if (readonly && !fs.existsSync(dbPath)) return null;
  if (!readonly && dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath, readonly ? { readonly: true, fileMustExist: true } : undefined);
  if (readonly) {
    db.pragma('query_only = ON');
    db.pragma('cache_size = -32000');
    db.pragma('temp_store = MEMORY');
    db.pragma('mmap_size = 134217728');
  } else {
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('synchronous = NORMAL');
    applyCoursesSchema(db);
  }
  return db;
}

export function getCoursesDb(dbPath: string): Database.Database | null {
  if (cachedCoursesDb && cachedCoursesPath === dbPath) return cachedCoursesDb;
  if (cachedCoursesDb) {
    cachedCoursesDb.close();
    cachedCoursesDb = null;
  }
  cachedCoursesDb = openCoursesDatabase(dbPath, true);
  cachedCoursesPath = cachedCoursesDb ? dbPath : null;
  return cachedCoursesDb;
}

export function closeCoursesDb(): void {
  if (cachedCoursesDb) {
    cachedCoursesDb.close();
    cachedCoursesDb = null;
    cachedCoursesPath = null;
  }
}
