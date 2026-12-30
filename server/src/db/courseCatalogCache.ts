import fs from 'fs';
import type Database from 'better-sqlite3';

export interface CachedCourseSection {
  slug: string;
  title: string;
  subtitle: string;
  loopTag: string;
  sortOrder: number;
  collectionCount: number;
  bookCount: number;
  lessonCount: number;
}

export interface CachedCourseCollection {
  slug: string;
  sectionSlug: string;
  title: string;
  subtitle: string;
  role: string;
  ageTracks: string[];
  skills: string[];
  stepLabel: string;
  coverLocal: string;
  coverCdn: string;
  bookCount: number;
  lessonCount: number;
  videoCount: number;
  pointReadCount: number;
  dubbingCount: number;
  examCount: number;
  singleMediaId: string;
  searchText: string;
}

export interface CachedCourseBook {
  mediaId: string;
  collectionSlug: string;
  sectionSlug: string;
  title: string;
  skills: string[];
  promoHighlight: string;
  dailyUsage: string;
  coverLocal: string;
  coverCdn: string;
  chapterCount: number;
  lessonCount: number;
  videoCount: number;
  audioCount: number;
  pointReadCount: number;
  dubbingCount: number;
  wordCount: number;
  examCount: number;
}

export interface CourseCatalogStore {
  versionTag: string;
  totals: { books: number; lessons: number };
  sections: CachedCourseSection[];
  sectionBySlug: Map<string, CachedCourseSection>;
  collections: CachedCourseCollection[];
  collectionsBySection: Map<string, CachedCourseCollection[]>;
  collectionBySlug: Map<string, CachedCourseCollection>;
  books: CachedCourseBook[];
  bookById: Map<string, CachedCourseBook>;
  booksByCollection: Map<string, CachedCourseBook[]>;
  wordsCache: Map<string, { etag: string; jsonBuf: Buffer; brBuf?: Buffer; gzBuf?: Buffer }>;
  examCache: Map<string, { primary: unknown; extras: unknown[] }>;
}

function parseArr(raw: unknown): string[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function lruSet<K, V>(map: Map<K, V>, key: K, val: V, max: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > max) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

const cacheByDb = new WeakMap<Database.Database, CourseCatalogStore>();

export function getCourseCatalog(cdb: Database.Database): CourseCatalogStore {
  const existing = cacheByDb.get(cdb);
  if (existing) return existing;

  const sections = (cdb.prepare('SELECT * FROM course_sections ORDER BY sort_order').all() as any[]).map((s) => ({
    slug: s.slug,
    title: s.title,
    subtitle: s.subtitle,
    loopTag: s.loop_tag,
    sortOrder: s.sort_order,
    collectionCount: s.collection_count,
    bookCount: s.book_count,
    lessonCount: s.lesson_count,
  }));
  const sectionBySlug = new Map(sections.map((s) => [s.slug, s]));

  const colRows = cdb.prepare(`
    SELECT c.* FROM course_collections c
    JOIN course_sections s ON s.slug = c.section_slug
    ORDER BY s.sort_order, c.sort_order
  `).all() as any[];
  const collections: CachedCourseCollection[] = [];
  const collectionBySlug = new Map<string, CachedCourseCollection>();
  const collectionsBySection = new Map<string, CachedCourseCollection[]>();
  for (const r of colRows) {
    const item: CachedCourseCollection = {
      slug: r.slug, sectionSlug: r.section_slug, title: r.title, subtitle: r.subtitle, role: r.role,
      ageTracks: parseArr(r.age_tracks_json), skills: parseArr(r.skills_json), stepLabel: r.step_label,
      coverLocal: r.cover_local, coverCdn: r.cover_cdn, bookCount: r.book_count, lessonCount: r.lesson_count,
      videoCount: r.video_count, pointReadCount: r.point_read_count, dubbingCount: r.dubbing_count,
      examCount: r.exam_count, singleMediaId: r.single_media_id || '',
      searchText: `${r.title} ${r.subtitle}`.toLowerCase(),
    };
    collections.push(item);
    collectionBySlug.set(item.slug, item);
    const list = collectionsBySection.get(item.sectionSlug) || [];
    list.push(item);
    collectionsBySection.set(item.sectionSlug, list);
  }

  const bookRows = cdb.prepare('SELECT * FROM course_books ORDER BY sort_order').all() as any[];
  const books: CachedCourseBook[] = [];
  const bookById = new Map<string, CachedCourseBook>();
  const booksByCollection = new Map<string, CachedCourseBook[]>();
  let totalLessons = 0;
  for (const b of bookRows) {
    totalLessons += Number(b.lesson_count) || 0;
    const item: CachedCourseBook = {
      mediaId: b.media_id, collectionSlug: b.collection_slug, sectionSlug: b.section_slug,
      title: b.title, skills: parseArr(b.skills_json), promoHighlight: b.promo_highlight,
      dailyUsage: b.daily_usage, coverLocal: b.cover_local, coverCdn: b.cover_cdn,
      chapterCount: b.chapter_count, lessonCount: b.lesson_count, videoCount: b.video_count,
      audioCount: b.audio_count, pointReadCount: b.point_read_count, dubbingCount: b.dubbing_count,
      wordCount: b.word_count, examCount: b.exam_count,
    };
    books.push(item);
    bookById.set(item.mediaId, item);
    const list = booksByCollection.get(item.collectionSlug) || [];
    list.push(item);
    booksByCollection.set(item.collectionSlug, list);
  }

  let versionTag = `m${books.length}-${totalLessons}`;
  try {
    if (cdb.name && cdb.name !== ':memory:' && fs.existsSync(cdb.name)) {
      const st = fs.statSync(cdb.name);
      versionTag = `${Math.floor(st.mtimeMs).toString(36)}-${st.size.toString(36)}`;
    }
  } catch { /* fallback */ }

  const store: CourseCatalogStore = {
    versionTag,
    totals: { books: books.length, lessons: totalLessons },
    sections, sectionBySlug, collections, collectionsBySection, collectionBySlug,
    books, bookById, booksByCollection,
    wordsCache: new Map(), examCache: new Map(),
  };
  cacheByDb.set(cdb, store);
  return store;
}
