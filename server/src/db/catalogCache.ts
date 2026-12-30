import type Database from 'better-sqlite3';

export interface CachedSeries {
  slug: string;
  title: string;
  description: string;
  levelTag: string;
  sortOrder: number;
  bookCount: number;
  coverPath: string;
}

export interface CachedPage {
  pageNo: number;
  imagePath: string;
  textEn: string;
  textZh: string;
  textEnL: string;
  textZhL: string;
  dubStart: number | null;
  dubEnd: number | null;
  animStart: number | null;
  animEnd: number | null;
  isSilent: boolean;
  vocab: unknown[];
  sentence: unknown;
  publicJson: {
    pageNo: number;
    imagePath: string;
    textEn: string;
    textZh: string;
    dubStart: number | null;
    dubEnd: number | null;
    animStart: number | null;
    animEnd: number | null;
    isSilent: boolean;
    vocab: unknown[];
    sentence: unknown;
  };
}

export interface CachedBook {
  id: string;
  seriesSlug: string;
  seriesTitle: string;
  number: string;
  numberInt: number;
  sortOrder: number;
  title: string;
  mission: string;
  coverPath: string;
  printedCoverPath: string;
  frontPath: string;
  backPath: string;
  coverLayout: string;
  dubAudioPath: string;
  dubAudioSource: string;
  animAudioPath: string;
  animSrtPath: string;
  pageCount: number;
  hasDubTiming: boolean;
  hasAnimTiming: boolean;
  hasLearning: boolean;
  prevBook: { id: string; title: string } | null;
  nextBook: { id: string; title: string } | null;
  titleL: string;
  missionL: string;
  numberL: string;
  idL: string;
  allTextL: string;
  pages: CachedPage[];
  publicPages: CachedPage['publicJson'][];
  animCaptions: Array<[number, number, string]>;
  contextPatches: Record<string, Record<string, { phrase: string; zh: string }>>;
}

export interface CachedDictEntry {
  word: string;
  head: string;
  ipa: string[];
  zh: string[];
  audioPath: string;
  audioKind: string;
  clip: { audioPath: string; startSec: number; endSec: number } | null;
}

export interface CatalogStore {
  series: CachedSeries[];
  seriesBySlug: Map<string, CachedSeries>;
  books: CachedBook[];
  bookById: Map<string, CachedBook>;
  dictByWord: Map<string, CachedDictEntry>;
  patchByKey: Map<string, { phrase: string; zh: string }>;
  clipByKey: Map<string, { audioPath: string; startSec: number; endSec: number }>;
  counts: {
    seriesCount: number;
    booksCount: number;
    pagesCount: number;
    dictCount: number;
    patchesCount: number;
  };
}

const storeByDb = new WeakMap<Database.Database, CatalogStore>();

export function getCatalog(db: Database.Database): CatalogStore {
  const existing = storeByDb.get(db);
  if (existing) return existing;

  const seriesRows = db
    .prepare('SELECT slug, title, description, level_tag, sort_order, book_count, cover_path FROM series ORDER BY sort_order ASC')
    .all() as any[];
  const series: CachedSeries[] = [];
  const seriesBySlug = new Map<string, CachedSeries>();
  const seriesOrder = new Map<string, number>();
  for (const r of seriesRows) {
    const item: CachedSeries = {
      slug: r.slug,
      title: r.title,
      description: r.description,
      levelTag: r.level_tag,
      sortOrder: r.sort_order,
      bookCount: r.book_count,
      coverPath: r.cover_path,
    };
    series.push(item);
    seriesBySlug.set(item.slug, item);
    seriesOrder.set(item.slug, item.sortOrder);
  }

  const pagesByBook = new Map<string, CachedPage[]>();
  const pageRows = db.prepare('SELECT * FROM book_pages ORDER BY book_id ASC, page_no ASC').all() as any[];
  for (const p of pageRows) {
    const vocab = JSON.parse(p.vocab_json || '[]');
    const sentence = JSON.parse(p.sentence_json || 'null');
    const publicJson = {
      pageNo: p.page_no,
      imagePath: p.image_path,
      textEn: p.text_en,
      textZh: p.text_zh,
      dubStart: p.dub_start,
      dubEnd: p.dub_end,
      animStart: p.anim_start,
      animEnd: p.anim_end,
      isSilent: p.is_silent === 1,
      vocab,
      sentence,
    };
    const page: CachedPage = {
      ...publicJson,
      textEnL: String(p.text_en || '').toLowerCase(),
      textZhL: String(p.text_zh || '').toLowerCase(),
      publicJson,
    };
    let list = pagesByBook.get(p.book_id);
    if (!list) {
      list = [];
      pagesByBook.set(p.book_id, list);
    }
    list.push(page);
  }

  const captionsByBook = new Map<string, Array<[number, number, string]>>();
  for (const c of db.prepare('SELECT book_id, start_sec, end_sec, text FROM book_anim_captions ORDER BY book_id ASC, seq ASC').all() as any[]) {
    let list = captionsByBook.get(c.book_id);
    if (!list) {
      list = [];
      captionsByBook.set(c.book_id, list);
    }
    list.push([c.start_sec, c.end_sec, c.text]);
  }

  const patchesByBook = new Map<string, Record<string, Record<string, { phrase: string; zh: string }>>>();
  const patchByKey = new Map<string, { phrase: string; zh: string }>();
  const patchRows = db.prepare('SELECT book_id, page_no, word, phrase, zh FROM dict_context_patches').all() as any[];
  for (const p of patchRows) {
    const val = { phrase: p.phrase, zh: p.zh };
    patchByKey.set(`${p.book_id}:${p.page_no}:${p.word}`, val);
    let bm = patchesByBook.get(p.book_id);
    if (!bm) {
      bm = {};
      patchesByBook.set(p.book_id, bm);
    }
    const pk = String(p.page_no);
    if (!bm[pk]) bm[pk] = {};
    bm[pk][p.word] = val;
  }

  const clipByKey = new Map<string, { audioPath: string; startSec: number; endSec: number }>();
  for (const cl of db.prepare('SELECT book_id, page_no, word, audio_path, start_sec, end_sec FROM book_word_clips').all() as any[]) {
    clipByKey.set(`${cl.book_id}:${cl.page_no}:${cl.word}`, {
      audioPath: cl.audio_path,
      startSec: cl.start_sec,
      endSec: cl.end_sec,
    });
  }

  const dictByWord = new Map<string, CachedDictEntry>();
  const dictRows = db.prepare('SELECT * FROM dict_entries').all() as any[];
  for (const r of dictRows) {
    dictByWord.set(r.word, {
      word: r.word,
      head: r.head,
      ipa: JSON.parse(r.ipa_json || '[]'),
      zh: JSON.parse(r.zh_json || '[]'),
      audioPath: r.audio_path || '',
      audioKind: r.audio_kind || '',
      clip: r.clip_audio_path
        ? { audioPath: r.clip_audio_path, startSec: r.clip_start, endSec: r.clip_end }
        : null,
    });
  }

  const bookRows = db.prepare('SELECT * FROM books').all() as any[];
  bookRows.sort((a, b) => {
    const sa = seriesOrder.get(a.series_slug) ?? 0;
    const sb = seriesOrder.get(b.series_slug) ?? 0;
    return sa !== sb ? sa - sb : a.sort_order - b.sort_order;
  });

  const books: CachedBook[] = [];
  const bookById = new Map<string, CachedBook>();
  const booksBySeries = new Map<string, CachedBook[]>();

  for (const b of bookRows) {
    const numInt = /^\d+$/.test(String(b.number || '').trim()) ? Number(b.number) : -1;
    const item: CachedBook = {
      id: b.id,
      seriesSlug: b.series_slug,
      seriesTitle: seriesBySlug.get(b.series_slug)?.title || b.series_slug,
      number: b.number,
      numberInt: numInt,
      sortOrder: b.sort_order,
      title: b.title,
      mission: b.mission,
      coverPath: b.cover_path,
      printedCoverPath: b.printed_cover_path,
      frontPath: b.front_path,
      backPath: b.back_path,
      coverLayout: b.cover_layout,
      dubAudioPath: b.dub_audio_path,
      dubAudioSource: b.dub_audio_source,
      animAudioPath: b.anim_audio_path,
      animSrtPath: b.anim_srt_path,
      pageCount: b.page_count,
      hasDubTiming: b.has_dub_timing === 1,
      hasAnimTiming: b.has_anim_timing === 1,
      hasLearning: b.has_learning === 1,
      prevBook: null,
      nextBook: null,
      titleL: String(b.title || '').toLowerCase(),
      missionL: String(b.mission || '').toLowerCase(),
      numberL: String(b.number || '').toLowerCase(),
      idL: String(b.id || '').toLowerCase(),
      allTextL: (pagesByBook.get(b.id) || []).map((p) => p.textEnL + '\n' + p.textZhL).join('\n'),
      pages: pagesByBook.get(b.id) || [],
      publicPages: (pagesByBook.get(b.id) || []).map((p) => p.publicJson),
      animCaptions: captionsByBook.get(b.id) || [],
      contextPatches: patchesByBook.get(b.id) || {},
    };
    books.push(item);
    bookById.set(item.id, item);
    let sList = booksBySeries.get(item.seriesSlug);
    if (!sList) {
      sList = [];
      booksBySeries.set(item.seriesSlug, sList);
    }
    sList.push(item);
  }

  for (const list of booksBySeries.values()) {
    for (let i = 0; i < list.length; i++) {
      if (i > 0) list[i].prevBook = { id: list[i - 1].id, title: list[i - 1].title };
      if (i + 1 < list.length) list[i].nextBook = { id: list[i + 1].id, title: list[i + 1].title };
    }
  }

  const store: CatalogStore = {
    series,
    seriesBySlug,
    books,
    bookById,
    dictByWord,
    patchByKey,
    clipByKey,
    counts: {
      seriesCount: series.length,
      booksCount: books.length,
      pagesCount: pageRows.length,
      dictCount: dictRows.length,
      patchesCount: patchRows.length,
    },
  };
  storeByDb.set(db, store);
  return store;
}
