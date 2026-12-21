import { config } from '../server/src/config';
import { closeDb, getDb } from '../server/src/db/connection';
import {
  loadSourceData,
  normalizeMediaRelPath,
  type LoadedSourceData,
  type RawDictEntry,
} from './load-source';

const SERIES_META: Record<
  string,
  { sortOrder: number; levelTag: string; description: string }
> = {
  'bird-kip': {
    sortOrder: 1,
    levelTag: 'Level 1',
    description: '小鸟与花栗鼠的温馨日常故事，句型简短生动，适合英语启蒙。',
  },
  'sam-lucky': {
    sortOrder: 2,
    levelTag: 'Level 1',
    description: 'Sam 和小狗 Lucky 的生活趣事，高频日常表达丰富。',
  },
  'big-green-forest': {
    sortOrder: 3,
    levelTag: 'Level 2',
    description: '大绿森林里的动物伙伴故事，词汇自然复现。',
  },
  'peter-rabbit': {
    sortOrder: 4,
    levelTag: 'Level 2',
    description: '比得兔经典分级系列，18 个主题故事共 72 册。',
  },
  'wacky-ricky': {
    sortOrder: 5,
    levelTag: 'Level 2',
    description: '搞怪男孩 Ricky 的校园与家庭冒险，幽默有趣。',
  },
  'space-patrol': {
    sortOrder: 6,
    levelTag: 'Level 3',
    description: '太空巡逻队科幻任务冒险，共 96 册连续剧情。',
  },
};

function cleanStr(input?: string | null): string {
  if (!input || typeof input !== 'string') return '';
  return input.replace(/\r/g, '').trim();
}

function cleanStrList(list?: string[]): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const cleaned = cleanStr(item);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
}

function computeDubEnd(
  timingMap: Record<string, number> | undefined,
  pageNo: number
): number | null {
  if (!timingMap) return null;
  const start = timingMap[String(pageNo)];
  if (typeof start !== 'number') return null;
  const sortedPages = Object.entries(timingMap)
    .map(([k, v]) => ({ p: Number(k), t: v }))
    .filter((x) => Number.isFinite(x.p) && typeof x.t === 'number')
    .sort((a, b) => a.p - b.p);
  const idx = sortedPages.findIndex((x) => x.p === pageNo);
  if (idx >= 0 && idx + 1 < sortedPages.length) {
    const nextStart = sortedPages[idx + 1].t;
    if (nextStart > start) return nextStart;
  }
  return null;
}

function mergeDictEntries(data: LoadedSourceData) {
  const allKeys = new Set<string>([
    ...Object.keys(data.wordRefEntries),
    ...Object.keys(data.dictMain),
    ...Object.keys(data.dictSpacePatrol),
    ...Object.keys(data.offlineWords),
    ...Object.keys(data.spPronunciations),
  ]);

  const rows: Array<{
    word: string;
    head: string;
    ipaJson: string;
    zhJson: string;
    audioPath: string;
    audioKind: string;
    clipAudioPath: string;
    clipStart: number | null;
    clipEnd: number | null;
  }> = [];

  for (const rawKey of allKeys) {
    const word = cleanStr(rawKey).toLowerCase();
    if (!word) continue;

    const ref: RawDictEntry | undefined = data.wordRefEntries[rawKey];
    const main: RawDictEntry | undefined = data.dictMain[rawKey];
    const sp: RawDictEntry | undefined = data.dictSpacePatrol[rawKey];

    const head = cleanStr(ref?.head || main?.head || sp?.head) || word;
    const ipa = cleanStrList(ref?.ipa?.length ? ref.ipa : main?.ipa?.length ? main.ipa : sp?.ipa);
    const zh = cleanStrList(ref?.zh?.length ? ref.zh : main?.zh?.length ? main.zh : sp?.zh);

    const ow = data.offlineWords[rawKey] || data.offlineWords[word];
    const pr = data.spPronunciations[rawKey] || data.spPronunciations[word];
    const audioPath = normalizeMediaRelPath(ow?.file || pr?.file);
    const audioKind = cleanStr(ow?.kind || pr?.kind);

    const clip = data.wordClipsGlobal[rawKey] || data.wordClipsGlobal[word];
    const clipAudioPath = Array.isArray(clip) ? normalizeMediaRelPath(clip[0]) : '';
    const clipStart = Array.isArray(clip) && typeof clip[1] === 'number' ? clip[1] : null;
    const clipEnd = Array.isArray(clip) && typeof clip[2] === 'number' ? clip[2] : null;

    rows.push({
      word,
      head,
      ipaJson: JSON.stringify(ipa),
      zhJson: JSON.stringify(zh),
      audioPath,
      audioKind: audioPath ? audioKind || 'youdao' : clipAudioPath ? 'clip' : '',
      clipAudioPath,
      clipStart,
      clipEnd,
    });
  }
  return rows;
}

function importAllBooks(): void {
  const data = loadSourceData(config.sourceBooksDir);
  const db = getDb(config.dbPath);

  const seriesMap = new Map<
    string,
    { slug: string; title: string; count: number; coverPath: string }
  >();
  for (const ep of data.episodes) {
    const existing = seriesMap.get(ep.series);
    if (!existing) {
      seriesMap.set(ep.series, {
        slug: ep.series,
        title: cleanStr(ep.seriesTitle),
        count: 1,
        coverPath: normalizeMediaRelPath(ep.cover),
      });
    } else {
      existing.count++;
    }
  }

  const upsertSeries = db.prepare(`
    INSERT OR REPLACE INTO series (slug, title, description, level_tag, sort_order, book_count, cover_path)
    VALUES (@slug, @title, @description, @levelTag, @sortOrder, @bookCount, @coverPath)
  `);
  const upsertBook = db.prepare(`
    INSERT OR REPLACE INTO books (
      id, series_slug, number, sort_order, title, mission,
      cover_path, printed_cover_path, front_path, back_path, cover_layout,
      dub_audio_path, dub_audio_source, anim_audio_path, anim_srt_path,
      page_count, has_dub_timing, has_anim_timing, has_learning
    ) VALUES (
      @id, @seriesSlug, @number, @sortOrder, @title, @mission,
      @coverPath, @printedCoverPath, @frontPath, @backPath, @coverLayout,
      @dubAudioPath, @dubAudioSource, @animAudioPath, @animSrtPath,
      @pageCount, @hasDubTiming, @hasAnimTiming, @hasLearning
    )
  `);
  const upsertPage = db.prepare(`
    INSERT OR REPLACE INTO book_pages (
      book_id, page_no, image_path, text_en, text_zh,
      dub_start, dub_end, anim_start, anim_end, is_silent, vocab_json, sentence_json
    ) VALUES (
      @bookId, @pageNo, @imagePath, @textEn, @textZh,
      @dubStart, @dubEnd, @animStart, @animEnd, @isSilent, @vocabJson, @sentenceJson
    )
  `);
  const insertCaption = db.prepare(`
    INSERT INTO book_anim_captions (book_id, seq, start_sec, end_sec, text)
    VALUES (?, ?, ?, ?, ?)
  `);
  const upsertDict = db.prepare(`
    INSERT OR REPLACE INTO dict_entries (
      word, head, ipa_json, zh_json, audio_path, audio_kind, clip_audio_path, clip_start, clip_end
    ) VALUES (
      @word, @head, @ipaJson, @zhJson, @audioPath, @audioKind, @clipAudioPath, @clipStart, @clipEnd
    )
  `);
  const upsertPatch = db.prepare(`
    INSERT OR REPLACE INTO dict_context_patches (book_id, page_no, word, phrase, zh)
    VALUES (?, ?, ?, ?, ?)
  `);
  const upsertWordClip = db.prepare(`
    INSERT OR REPLACE INTO book_word_clips (book_id, page_no, word, audio_path, start_sec, end_sec)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const dictRows = mergeDictEntries(data);
  const seriesCounter = new Map<string, number>();

  const runTx = db.transaction(() => {
    db.exec('DELETE FROM book_anim_captions; DELETE FROM book_word_clips; DELETE FROM dict_context_patches;');
    for (const s of seriesMap.values()) {
      const meta = SERIES_META[s.slug] || { sortOrder: 99, levelTag: '', description: '' };
      upsertSeries.run({
        slug: s.slug,
        title: s.title,
        description: meta.description,
        levelTag: meta.levelTag,
        sortOrder: meta.sortOrder,
        bookCount: s.count,
        coverPath: s.coverPath,
      });
    }
    for (const ep of data.episodes) {
      const sortOrder = (seriesCounter.get(ep.series) || 0) + 1;
      seriesCounter.set(ep.series, sortOrder);
      const dubMap = data.dubTiming[ep.id];
      const anim = data.animTracks[ep.id];
      const learnMap = data.learning[ep.id];
      const pages = ep.pages || [];
      upsertBook.run({
        id: ep.id,
        seriesSlug: ep.series,
        number: cleanStr(ep.number),
        sortOrder,
        title: cleanStr(ep.title),
        mission: cleanStr(ep.mission),
        coverPath: normalizeMediaRelPath(ep.cover),
        printedCoverPath: normalizeMediaRelPath(ep.printedCover),
        frontPath: normalizeMediaRelPath(ep.front),
        backPath: normalizeMediaRelPath(ep.back),
        coverLayout: cleanStr(ep.coverLayout) || 'standard',
        dubAudioPath: normalizeMediaRelPath(ep.audio),
        dubAudioSource: cleanStr(ep.audioSource),
        animAudioPath: normalizeMediaRelPath(anim?.file),
        animSrtPath: normalizeMediaRelPath(anim?.subtitle),
        pageCount: pages.length,
        hasDubTiming: dubMap && Object.keys(dubMap).length > 0 ? 1 : 0,
        hasAnimTiming: anim?.timing && Object.keys(anim.timing).length > 0 ? 1 : 0,
        hasLearning: learnMap && Object.keys(learnMap).length > 0 ? 1 : 0,
      });
      for (const pg of pages) {
        const pk = String(pg.page);
        const textEn = cleanStr(pg.text);
        const lp = learnMap?.[pk];
        const vocab = Array.isArray(lp?.vocab)
          ? lp.vocab.map(([w, m]) => [cleanStr(w), cleanStr(m)])
          : [];
        const sentence = Array.isArray(lp?.sentence)
          ? [cleanStr(lp.sentence[0]), cleanStr(lp.sentence[1])]
          : null;
        upsertPage.run({
          bookId: ep.id,
          pageNo: pg.page,
          imagePath: normalizeMediaRelPath(pg.image),
          textEn,
          textZh: cleanStr(lp?.zh),
          dubStart: typeof dubMap?.[pk] === 'number' ? dubMap[pk] : null,
          dubEnd: computeDubEnd(dubMap, pg.page),
          animStart: typeof anim?.timing?.[pk] === 'number' ? anim.timing[pk] : null,
          animEnd: typeof anim?.ends?.[pk] === 'number' ? anim.ends[pk] : null,
          isSilent: textEn.length === 0 ? 1 : 0,
          vocabJson: JSON.stringify(vocab),
          sentenceJson: JSON.stringify(sentence),
        });
      }
      if (Array.isArray(anim?.captions)) {
        anim.captions.forEach((cap, idx) => {
          if (Array.isArray(cap) && cap.length >= 3) {
            insertCaption.run(ep.id, idx + 1, cap[0], cap[1], cleanStr(cap[2]));
          }
        });
      }
    }
    for (const row of dictRows) upsertDict.run(row);
    const validBookIds = new Set(data.episodes.map((e) => e.id));
    for (const [key, patchMap] of Object.entries(data.wordRefPatches)) {
      const [bookId, pageStr] = key.split(':');
      const pageNo = Number(pageStr);
      if (!validBookIds.has(bookId) || !Number.isFinite(pageNo)) continue;
      for (const [word, pair] of Object.entries(patchMap || {})) {
        if (Array.isArray(pair)) {
          upsertPatch.run(bookId, pageNo, cleanStr(word).toLowerCase(), cleanStr(pair[0]), cleanStr(pair[1]));
        }
      }
    }
    for (const [bookId, pageMap] of Object.entries(data.wordClips)) {
      if (!validBookIds.has(bookId)) continue;
      for (const [pageStr, wordMap] of Object.entries(pageMap || {})) {
        const pageNo = Number(pageStr);
        if (!Number.isFinite(pageNo)) continue;
        for (const [word, clip] of Object.entries(wordMap || {})) {
          if (Array.isArray(clip) && clip.length >= 3) {
            upsertWordClip.run(bookId, pageNo, cleanStr(word).toLowerCase(), normalizeMediaRelPath(clip[0]), clip[1], clip[2]);
          }
        }
      }
    }
  });

  runTx();
  const counts = {
    series: (db.prepare('SELECT COUNT(*) as c FROM series').get() as any).c,
    books: (db.prepare('SELECT COUNT(*) as c FROM books').get() as any).c,
    pages: (db.prepare('SELECT COUNT(*) as c FROM book_pages').get() as any).c,
    captions: (db.prepare('SELECT COUNT(*) as c FROM book_anim_captions').get() as any).c,
    dict: (db.prepare('SELECT COUNT(*) as c FROM dict_entries').get() as any).c,
    patches: (db.prepare('SELECT COUNT(*) as c FROM dict_context_patches').get() as any).c,
    wordClips: (db.prepare('SELECT COUNT(*) as c FROM book_word_clips').get() as any).c,
  };
  console.log('[import] Completed successfully:', JSON.stringify(counts));
  closeDb();
}

if (require.main === module) {
  importAllBooks();
}
