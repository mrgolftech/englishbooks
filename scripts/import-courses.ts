import fs from 'fs';
import path from 'path';
import type Database from 'better-sqlite3';
import { config } from '../server/src/config';
import { openCoursesDatabase } from '../server/src/db/courseSchema';
import { COURSE_SECTIONS, PRESCHOOL_COLLECTIONS, type CollectionDef } from './course-taxonomy';
import { mergeAllCollections } from './course-taxonomy-curated';
import { cleanText, normalizeTitle, parseSrtFile, pickNum, readJsonSafe, resolveRel } from './import-courses-helpers';

const ALL_COLLECTIONS = mergeAllCollections(PRESCHOOL_COLLECTIONS);

function getArg(flag: string, fallback: string): string {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const SOURCE_DIR = path.resolve(getArg('--source', process.env.COURSE_MEDIA_DIR || 'F:\\袋鼠培优\\data-export'));
const OUT_DB = path.resolve(getArg('--out', process.env.COURSES_DB_PATH || path.join(path.dirname(config.dbPath), 'courses.db')));

function loadSelfBookMap(): Map<string, string> {
  const map = new Map<string, string>();
  if (!fs.existsSync(config.dbPath)) return map;
  const mainDb = openCoursesDatabase(config.dbPath, true);
  if (!mainDb) return map;
  try {
    const rows = mainDb
      .prepare("SELECT id, title, number FROM books WHERE series_slug = 'big-green-forest'")
      .all() as Array<{ id: string; title: string; number: string }>;
    for (const r of rows) {
      map.set(normalizeTitle(r.title), r.id);
    }
  } finally {
    mainDb.close();
  }
  return map;
}

function buildTaxonomyLookup(): Map<string, { col: CollectionDef; orderInCol: number }> {
  const lookup = new Map<string, { col: CollectionDef; orderInCol: number }>();
  for (const col of ALL_COLLECTIONS) {
    col.mediaIds.forEach((mid, idx) => {
      if (lookup.has(mid)) {
        throw new Error(`Duplicate mediaId in taxonomy: ${mid}`);
      }
      lookup.set(mid, { col, orderInCol: idx + 1 });
    });
  }
  return lookup;
}

function main() {
  const startedAt = Date.now();
  const allPath = path.join(SOURCE_DIR, 'index', 'catalog_all.json');
  const prePath = path.join(SOURCE_DIR, 'index', 'catalog_preschool.json');
  if (!fs.existsSync(allPath)) {
    throw new Error(`catalog_all.json not found at ${allPath}`);
  }
  const catalogAll = readJsonSafe<any>(allPath);
  const catalogPre = fs.existsSync(prePath) ? readJsonSafe<any>(prePath) : null;
  const preschoolPhaseMap = new Map<string, string>();
  for (const ph of catalogPre?.phases || []) {
    for (const s of ph.series || []) {
      for (const b of s.books || []) {
        preschoolPhaseMap.set(String(b.mediaId), ph.phase_id);
      }
    }
  }
  const taxonomyLookup = buildTaxonomyLookup();
  const selfBookMap = loadSelfBookMap();

  const catalogBooks = new Map<string, { bookDir: string; phaseId: string; datasetView: 'preschool' | 'curated' }>();
  for (const b of catalogAll.books || []) {
    const mid = String(b.mediaId);
    const phaseId = preschoolPhaseMap.get(mid) || '';
    catalogBooks.set(mid, {
      bookDir: b.book_dir,
      phaseId,
      datasetView: preschoolPhaseMap.has(mid) ? 'preschool' : 'curated',
    });
  }

  for (const mid of catalogBooks.keys()) {
    if (!taxonomyLookup.has(mid)) throw new Error(`Missing mediaId in course-taxonomy: ${mid}`);
  }
  for (const mid of taxonomyLookup.keys()) {
    if (!catalogBooks.has(mid)) throw new Error(`Unknown mediaId in course-taxonomy: ${mid}`);
  }

  const tmpDbPath = `${OUT_DB}.tmp`;
  for (const p of [tmpDbPath, `${tmpDbPath}-wal`, `${tmpDbPath}-shm`]) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  const db = openCoursesDatabase(tmpDbPath, false)!;
  runImport(db, catalogBooks, taxonomyLookup, selfBookMap);

  db.pragma('wal_checkpoint(TRUNCATE)');
  db.exec('VACUUM');
  const integrity = db.pragma('integrity_check', { simple: true });
  if (integrity !== 'ok') throw new Error(`Integrity check failed: ${String(integrity)}`);
  db.close();

  for (const suf of ['', '-wal', '-shm']) {
    if (fs.existsSync(`${OUT_DB}${suf}`)) fs.unlinkSync(`${OUT_DB}${suf}`);
  }
  fs.renameSync(tmpDbPath, OUT_DB);
  const sizeMb = (fs.statSync(OUT_DB).size / 1024 / 1024).toFixed(2);
  console.log(`[import-courses] Done in ${((Date.now() - startedAt) / 1000).toFixed(1)}s -> ${OUT_DB} (${sizeMb} MB)`);
}

function runImport(
  db: Database.Database,
  catalogBooks: Map<string, { bookDir: string; phaseId: string; datasetView: 'preschool' | 'curated' }>,
  taxonomyLookup: Map<string, { col: CollectionDef; orderInCol: number }>,
  selfBookMap: Map<string, string>
) {
  const insSection = db.prepare(`
    INSERT INTO course_sections (slug, title, subtitle, loop_tag, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insCollection = db.prepare(`
    INSERT INTO course_collections (
      slug, section_slug, dataset_view, title, subtitle, role, age_tracks_json,
      step_label, single_media_id, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insBook = db.prepare(`
    INSERT INTO course_books (
      media_id, collection_slug, section_slug, dataset_view, phase_id, stage_id,
      title, skills_json, promo_highlight, daily_usage, cover_local, cover_cdn,
      chapter_count, lesson_count, video_count, audio_count, point_read_count,
      dubbing_count, word_count, exam_count, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insChapter = db.prepare(`
    INSERT INTO course_chapters (media_id, chapter_id, seq, title, lesson_count, linked_series_slug)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insLesson = db.prepare(`
    INSERT INTO course_lessons (
      lesson_id, media_id, chapter_id, seq, title, book_type, audio_sec, video_sec,
      snapshot_local, snapshot_cdn, audio_local, audio_cdn, video_local, video_cdn,
      bg_audio_local, bg_audio_cdn, has_video, has_audio, has_bg_audio, has_pages,
      has_point_reads, has_srt, has_exam, page_count, word_count, exam_question_count, linked_book_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insPayload = db.prepare(`
    INSERT INTO course_lesson_payloads (lesson_id, pages_json, srt_json, dubbing_json, words_json)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insExam = db.prepare(`
    INSERT INTO course_exams (lesson_id, exam_code, title, question_count, extra_count, primary_json, extra_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insWord = db.prepare(`
    INSERT OR IGNORE INTO course_words_dict (
      word, head, phonetic, chinese, sample, sample_cn, phonics_json,
      audio_local, audio_cdn, sample_audio_local, sample_audio_cdn, picture_local, picture_cdn
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insFts = db.prepare(`
    INSERT INTO course_search_fts (lesson_id, media_id, collection_slug, section_slug, book_title, lesson_title, text_content)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const s of COURSE_SECTIONS) {
      insSection.run(s.slug, s.title, s.subtitle, s.loopTag, s.sortOrder);
    }
    for (const c of ALL_COLLECTIONS) {
      insCollection.run(
        c.slug, c.sectionSlug, c.datasetView, c.title, c.subtitle, c.role,
        JSON.stringify(c.ageTracks), c.stepLabel || '', c.mediaIds.length === 1 ? c.mediaIds[0] : '', c.sortOrder
      );
    }

    let totalBooks = 0;
    let totalLessons = 0;
    let totalExams = 0;
    let linkedCount = 0;
    const seenWords = new Set<string>();

    for (const [mediaId, { bookDir, phaseId, datasetView }] of catalogBooks.entries()) {
      const { col, orderInCol } = taxonomyLookup.get(mediaId)!;
      const bJson = readJsonSafe<any>(path.join(SOURCE_DIR, bookDir, 'book.json'));
      if (!bJson) throw new Error(`Missing book.json for ${mediaId}`);
      const pMem = bJson.memberships?.preschool || {};
      const cMem = bJson.memberships?.curated || {};
      const lessonsRaw: any[] = bJson.lessons || [];
      const chaptersRaw: any[] = bJson.chapters || [];
      const chLessonCount = new Map<string, number>();

      let vidCnt = 0;
      let audCnt = 0;
      let prCnt = 0;
      let dubCnt = 0;
      let wordCnt = 0;
      let examCnt = 0;

      const stagedLessons: Array<{ lj: any; srt: any[]; ej: any | null; linkedBookId: string }> = [];
      const bgfChapterId = mediaId === '54683160'
        ? String((chaptersRaw.find((c) => /big green forest/i.test(c.title || '')) || {}).chapterId || '')
        : '';

      for (const lSum of lessonsRaw) {
        const lj = readJsonSafe<any>(resolveRel(SOURCE_DIR, lSum.lesson_json));
        if (!lj) continue;
        const chId = String(lj.chapterId || '');
        chLessonCount.set(chId, (chLessonCount.get(chId) || 0) + 1);
        const srt = lj.media?.subtitles_srt ? parseSrtFile(resolveRel(SOURCE_DIR, lj.media.subtitles_srt)) : [];
        const ej = lj.exam?.exam_json ? readJsonSafe<any>(resolveRel(SOURCE_DIR, lj.exam.exam_json)) : null;

        let linkedBookId = '';
        if (bgfChapterId && chId === bgfChapterId) {
          linkedBookId = selfBookMap.get(normalizeTitle(lj.title || '')) || '';
          if (linkedBookId) linkedCount += 1;
        }

        if (lj.media?.video) vidCnt += 1;
        if (lj.media?.audio) audCnt += 1;
        if ((lj.pages || []).some((p: any) => (p.point_reads || []).length > 0)) prCnt += 1;
        if (lj.media?.bg_audio) dubCnt += 1;
        wordCnt += (lj.words || []).length;
        if (ej?.primary) examCnt += 1;
        stagedLessons.push({ lj, srt, ej, linkedBookId });
      }

      insBook.run(
        mediaId, col.slug, col.sectionSlug, datasetView, phaseId || pMem.phase_id || '',
        cMem.stage_id || '', cleanText(bJson.title || ''), JSON.stringify(bJson.skills || []),
        cleanText(bJson.promo_highlight || ''), cleanText(pMem.daily_usage || ''),
        bJson.cover || '', bJson.cover_url || '', chaptersRaw.length, stagedLessons.length,
        vidCnt, audCnt, prCnt, dubCnt, wordCnt, examCnt, orderInCol
      );
      totalBooks += 1;

      chaptersRaw.forEach((ch: any, idx: number) => {
        const chId = String(ch.chapterId || idx + 1);
        const linkedSeries = bgfChapterId && chId === bgfChapterId ? 'big-green-forest' : '';
        insChapter.run(mediaId, chId, pickNum(ch.index) || idx + 1, cleanText(ch.title || `第 ${idx + 1} 章`), chLessonCount.get(chId) || 0, linkedSeries);
      });

      for (const { lj, srt, ej, linkedBookId } of stagedLessons) {
        const lid = String(lj.lessonId);
        const pages = (lj.pages || []).map((p: any) => ({
          page: pickNum(p.page),
          imageLocal: p.image || '',
          imageCdn: p.image_url || '',
          en: cleanText(p.en),
          cn: cleanText(p.cn),
          start: p.start ?? null,
          end: p.end ?? null,
          pointReads: (p.point_reads || []).map((pr: any) => ({
            index: String(pr.index ?? ''),
            en: cleanText(pr.en),
            cn: cleanText(pr.cn),
            start: pr.start ?? null,
            end: pr.end ?? null,
            rect: pr.rect || null,
          })),
        }));
        const dubbing = (lj.dubbing_timeline || []).map((d: any) => ({
          en: cleanText(d.en),
          cn: cleanText(d.cn),
          start: pickNum(d.start),
          end: pickNum(d.end),
        }));
        const words = (lj.words || []).map((w: any) => {
          const head = cleanText(w.word);
          const key = head.toLowerCase();
          if (key && !seenWords.has(key)) {
            seenWords.add(key);
            insWord.run(
              key, head, cleanText(w.phonetic), cleanText(w.chinese_full || w.chinese),
              cleanText(w.sample), cleanText(w.sample_cn), JSON.stringify(w.phonics || []),
              w.audio || '', w.audio_url || '', w.sample_audio || '', w.sample_audio_url || '',
              w.picture || '', w.picture_url || ''
            );
          }
          return {
            word: head, phonetic: cleanText(w.phonetic), chinese: cleanText(w.chinese_full || w.chinese),
            sample: cleanText(w.sample), sampleCn: cleanText(w.sample_cn), phonics: w.phonics || [],
            audioLocal: w.audio || '', audioCdn: w.audio_url || '',
            sampleAudioLocal: w.sample_audio || '', sampleAudioCdn: w.sample_audio_url || '',
            pictureLocal: w.picture || '', pictureCdn: w.picture_url || '',
          };
        });

        const hasPointReads = pages.some((p: any) => p.pointReads.length > 0) ? 1 : 0;
        const examQuestions = ej?.primary?.questions?.length || 0;
        const extraExams = Array.isArray(ej?.extra_exams) ? ej.extra_exams : [];
        insLesson.run(
          lid, mediaId, String(lj.chapterId || ''), pickNum(lj.seq), cleanText(lj.title || ''),
          cleanText(lj.bookType || 'book'), pickNum(lj.audioSecond), pickNum(lj.videoSecond),
          lj.media?.snapshot || '', lj.source_urls?.snapshot || '',
          lj.media?.audio || '', lj.source_urls?.audio || '',
          lj.media?.video || '', lj.source_urls?.video || '',
          lj.media?.bg_audio || '', lj.source_urls?.bg_audio || '',
          lj.media?.video ? 1 : 0, lj.media?.audio ? 1 : 0, lj.media?.bg_audio ? 1 : 0,
          pages.length > 0 ? 1 : 0, hasPointReads, srt.length > 0 ? 1 : 0,
          examQuestions > 0 ? 1 : 0, pages.length, words.length, examQuestions, linkedBookId
        );
        insPayload.run(lid, JSON.stringify(pages), JSON.stringify(srt), JSON.stringify(dubbing), JSON.stringify(words));
        if (examQuestions > 0) {
          insExam.run(
            lid, String(ej.primary.examcode || ''), cleanText(ej.primary.title || ''),
            examQuestions, extraExams.length, JSON.stringify(ej.primary), JSON.stringify(extraExams)
          );
          totalExams += 1;
        }
        const ftsText = pages.map((p: any) => `${p.en} ${p.cn}`).join(' ').slice(0, 1200)
          || srt.slice(0, 20).map((c: any) => `${c.en} ${c.cn}`).join(' ').slice(0, 1200);
        insFts.run(lid, mediaId, col.slug, col.sectionSlug, cleanText(bJson.title || ''), cleanText(lj.title || ''), ftsText);
        totalLessons += 1;
      }
    }

    db.exec(`
      UPDATE course_collections SET
        cover_local = COALESCE((SELECT cover_local FROM course_books WHERE collection_slug = course_collections.slug ORDER BY sort_order LIMIT 1), ''),
        cover_cdn = COALESCE((SELECT cover_cdn FROM course_books WHERE collection_slug = course_collections.slug ORDER BY sort_order LIMIT 1), ''),
        skills_json = COALESCE((SELECT skills_json FROM course_books WHERE collection_slug = course_collections.slug ORDER BY sort_order LIMIT 1), '[]'),
        book_count = (SELECT COUNT(*) FROM course_books WHERE collection_slug = course_collections.slug),
        lesson_count = (SELECT COALESCE(SUM(lesson_count), 0) FROM course_books WHERE collection_slug = course_collections.slug),
        video_count = (SELECT COALESCE(SUM(video_count), 0) FROM course_books WHERE collection_slug = course_collections.slug),
        point_read_count = (SELECT COALESCE(SUM(point_read_count), 0) FROM course_books WHERE collection_slug = course_collections.slug),
        dubbing_count = (SELECT COALESCE(SUM(dubbing_count), 0) FROM course_books WHERE collection_slug = course_collections.slug),
        exam_count = (SELECT COALESCE(SUM(exam_count), 0) FROM course_books WHERE collection_slug = course_collections.slug);

      UPDATE course_sections SET
        collection_count = (SELECT COUNT(*) FROM course_collections WHERE section_slug = course_sections.slug),
        book_count = (SELECT COALESCE(SUM(book_count), 0) FROM course_collections WHERE section_slug = course_sections.slug),
        lesson_count = (SELECT COALESCE(SUM(lesson_count), 0) FROM course_collections WHERE section_slug = course_sections.slug);
    `);

    console.log(
      `[import-courses] Books=${totalBooks}, Lessons=${totalLessons}, Exams=${totalExams}, UniqueWords=${seenWords.size}, LinkedSelfBooks=${linkedCount}`
    );
  });

  tx();
}

main();
