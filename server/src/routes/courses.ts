import zlib from 'zlib';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { getCourseCatalog, lruSet } from '../db/courseCatalogCache';
import { stmt } from '../db/stmtCache';
import { requireAuth } from '../middleware/auth';
import { getCourseMediaCtx, resolveCourseMedia } from '../utils/courseMedia';
import { normalizeExamPayload } from '../utils/examSanitizer';
import { AppError, asyncHandler } from '../utils/errors';
import { cstDayStartUtc } from '../utils/sql';

function requireCoursesDb(reqDb: Database.Database | null): Database.Database {
  if (!reqDb) {
    throw new AppError(503, 'COURSES_UNAVAILABLE', '启蒙课程库尚未导入，请先运行 npm run import:courses');
  }
  return reqDb;
}

function parseJsonArr<T = string>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function createCoursesRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/overview',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const ccat = getCourseCatalog(cdb);
      const userId = req.authUser!.id;
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);

      const progRows = stmt(
        req.db,
        `SELECT lesson_id, media_id, collection_slug, last_mode, last_page, last_position_sec, completed, last_studied_at
         FROM course_progress WHERE user_id = ? ORDER BY last_studied_at DESC LIMIT 3`
      ).all(userId) as Array<Record<string, any>>;

      const recentMetaMap = new Map<string, Record<string, any>>();
      if (progRows.length > 0) {
        const ids = progRows.map((p) => p.lesson_id);
        const ph = ids.map(() => '?').join(',');
        for (const m of cdb
          .prepare(
            `SELECT l.lesson_id, l.title AS lesson_title, l.seq, l.media_id, l.snapshot_local, l.snapshot_cdn
             FROM course_lessons l WHERE l.lesson_id IN (${ph})`
          )
          .all(...ids) as Array<Record<string, any>>) {
          recentMetaMap.set(m.lesson_id, m);
        }
      }

      const recent: Array<Record<string, any>> = [];
      for (const p of progRows) {
        const meta = recentMetaMap.get(p.lesson_id);
        const bMeta = meta ? ccat.bookById.get(meta.media_id) : undefined;
        if (!meta || !bMeta) continue;
        const cover = resolveCourseMedia(
          meta.snapshot_local || bMeta.coverLocal,
          meta.snapshot_cdn || bMeta.coverCdn,
          mode,
          localOk
        );
        recent.push({
          lessonId: meta.lesson_id,
          mediaId: meta.media_id,
          collectionSlug: bMeta.collectionSlug,
          sectionSlug: bMeta.sectionSlug,
          bookTitle: bMeta.title,
          lessonTitle: meta.lesson_title,
          seq: meta.seq,
          lastMode: p.last_mode,
          lastPage: p.last_page,
          completed: Boolean(p.completed),
          lastStudiedAt: p.last_studied_at,
          coverUrl: cover.url,
          coverFallbackUrl: cover.fallbackUrl,
        });
      }

      const todayStartUtc = cstDayStartUtc(0);
      const todayRows = stmt(
        req.db,
        `SELECT media_id, COALESCE(SUM(total_duration_sec), 0) AS sec, COUNT(*) AS cnt
         FROM course_progress WHERE user_id = ? AND last_studied_at >= ? GROUP BY media_id`
      ).all(userId, todayStartUtc) as Array<{ media_id: string; sec: number; cnt: number }>;

      const todayRead = stmt(
        req.db,
        `SELECT COALESCE(SUM(total_duration_sec), 0) AS sec, COUNT(*) AS cnt
         FROM reading_progress WHERE user_id = ? AND last_read_at >= ?`
      ).get(userId, todayStartUtc) as { sec: number; cnt: number } | undefined;

      const todayLoop = { listenSec: 0, watchSec: 0, readSec: 0, phonicsSec: 0, speakSec: 0, totalSec: 0, lessonsToday: 0 };
      for (const tr of todayRows) {
        const bMeta = ccat.bookById.get(tr.media_id);
        const sec = Number(tr.sec) || 0;
        todayLoop.totalSec += sec;
        todayLoop.lessonsToday += Number(tr.cnt) || 0;
        switch (bMeta?.sectionSlug) {
          case 'songs': todayLoop.listenSec += sec; break;
          case 'animations': todayLoop.watchSec += sec; break;
          case 'readers':
          case 'textbooks': todayLoop.readSec += sec; break;
          case 'phonics': todayLoop.phonicsSec += sec; break;
          case 'dubbing': todayLoop.speakSec += sec; break;
          default: todayLoop.readSec += sec; break;
        }
      }
      if (todayRead && (todayRead.cnt > 0 || todayRead.sec > 0)) {
        const rSec = Number(todayRead.sec) || 0;
        todayLoop.readSec += rSec;
        todayLoop.totalSec += rSec;
        todayLoop.lessonsToday += Number(todayRead.cnt) || 0;
      }

      res.json({
        mediaMode: mode,
        totals: ccat.totals,
        todayLoop,
        sections: ccat.sections,
        recent,
      });
    })
  );

  router.get(
    '/collections',
    asyncHandler((req, res) => {
      const ccat = getCourseCatalog(requireCoursesDb(req.coursesDb));
      const userId = req.authUser!.id;
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);

      const section = String(req.query.section || 'all').trim();
      const age = String(req.query.age || 'all').trim();
      const role = String(req.query.role || 'all').trim();
      const q = String(req.query.q || '').trim().toLowerCase();

      const rows = section && section !== 'all' ? ccat.collectionsBySection.get(section) || [] : ccat.collections;

      const progRows = stmt(
        req.db,
        `SELECT collection_slug, COUNT(*) AS studied, SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS done
         FROM course_progress WHERE user_id = ? GROUP BY collection_slug`
      ).all(userId) as Array<{ collection_slug: string; studied: number; done: number }>;
      const progMap = new Map(progRows.map((r) => [r.collection_slug, r]));

      const favSet = new Set(
        (
          stmt(
            req.db,
            "SELECT target_id FROM course_favorites WHERE user_id = ? AND target_type = 'collection'"
          ).all(userId) as Array<{ target_id: string }>
        ).map((r) => r.target_id)
      );

      const items = rows
        .filter((r) => {
          if (age !== 'all' && !r.ageTracks.includes(age)) return false;
          if (role !== 'all' && r.role !== role) return false;
          if (q && !r.searchText.includes(q)) return false;
          return true;
        })
        .map((r) => {
          const cover = resolveCourseMedia(r.coverLocal, r.coverCdn, mode, localOk);
          const pr = progMap.get(r.slug);
          return {
            slug: r.slug,
            sectionSlug: r.sectionSlug,
            title: r.title,
            subtitle: r.subtitle,
            role: r.role,
            ageTracks: r.ageTracks,
            skills: r.skills,
            stepLabel: r.stepLabel,
            coverUrl: cover.url,
            coverFallbackUrl: cover.fallbackUrl,
            bookCount: r.bookCount,
            lessonCount: r.lessonCount,
            videoCount: r.videoCount,
            pointReadCount: r.pointReadCount,
            dubbingCount: r.dubbingCount,
            examCount: r.examCount,
            singleMediaId: r.singleMediaId,
            studiedLessons: pr?.studied || 0,
            completedLessons: pr?.done || 0,
            isFavorite: favSet.has(r.slug),
          };
        });

      res.json({ items, total: items.length });
    })
  );

  router.get(
    '/collections/:slug',
    asyncHandler((req, res) => {
      const ccat = getCourseCatalog(requireCoursesDb(req.coursesDb));
      const userId = req.authUser!.id;
      const slug = String(req.params.slug || '').trim();
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);

      const col = ccat.collectionBySlug.get(slug);
      if (!col) throw new AppError(404, 'COLLECTION_NOT_FOUND', '课程合集不存在');

      const section = ccat.sectionBySlug.get(col.sectionSlug);
      const books = ccat.booksByCollection.get(slug) || [];

      const progRows = stmt(
        req.db,
        `SELECT media_id, COUNT(*) AS studied, SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS done
         FROM course_progress WHERE user_id = ? AND collection_slug = ? GROUP BY media_id`
      ).all(userId, slug) as Array<{ media_id: string; studied: number; done: number }>;
      const progMap = new Map(progRows.map((r) => [r.media_id, r]));

      const favSet = new Set(
        (
          stmt(
            req.db,
            "SELECT target_id FROM course_favorites WHERE user_id = ? AND target_type = 'book'"
          ).all(userId) as Array<{ target_id: string }>
        ).map((r) => r.target_id)
      );

      const cover = resolveCourseMedia(col.coverLocal, col.coverCdn, mode, localOk);
      res.json({
        collection: {
          slug: col.slug,
          sectionSlug: col.sectionSlug,
          sectionTitle: section?.title || '',
          title: col.title,
          subtitle: col.subtitle,
          role: col.role,
          ageTracks: col.ageTracks,
          stepLabel: col.stepLabel,
          coverUrl: cover.url,
          coverFallbackUrl: cover.fallbackUrl,
          bookCount: col.bookCount,
          lessonCount: col.lessonCount,
        },
        books: books.map((b) => {
          const c = resolveCourseMedia(b.coverLocal, b.coverCdn, mode, localOk);
          const pr = progMap.get(b.mediaId);
          return {
            mediaId: b.mediaId,
            title: b.title,
            skills: b.skills,
            promoHighlight: b.promoHighlight,
            dailyUsage: b.dailyUsage,
            coverUrl: c.url,
            coverFallbackUrl: c.fallbackUrl,
            chapterCount: b.chapterCount,
            lessonCount: b.lessonCount,
            videoCount: b.videoCount,
            audioCount: b.audioCount,
            pointReadCount: b.pointReadCount,
            dubbingCount: b.dubbingCount,
            wordCount: b.wordCount,
            examCount: b.examCount,
            studiedLessons: pr?.studied || 0,
            completedLessons: pr?.done || 0,
            isFavorite: favSet.has(b.mediaId),
          };
        }),
      });
    })
  );

  router.get(
    '/books/:mediaId',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const ccat = getCourseCatalog(cdb);
      const userId = req.authUser!.id;
      const mediaId = String(req.params.mediaId || '').trim();
      const chapterId = String(req.query.chapter || 'all').trim();
      const status = String(req.query.status || 'all').trim();
      const q = String(req.query.q || '').trim().toLowerCase();
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);

      const book = ccat.bookById.get(mediaId);
      if (!book) throw new AppError(404, 'COURSE_BOOK_NOT_FOUND', '课程教材不存在');

      const collection = ccat.collectionBySlug.get(book.collectionSlug);
      const section = ccat.sectionBySlug.get(book.sectionSlug);
      const chapters = stmt(cdb, 'SELECT * FROM course_chapters WHERE media_id = ? ORDER BY seq').all(mediaId) as Array<Record<string, any>>;

      const allLessons = (
        chapterId && chapterId !== 'all'
          ? stmt(cdb, 'SELECT * FROM course_lessons WHERE media_id = ? AND chapter_id = ? ORDER BY seq').all(mediaId, chapterId)
          : stmt(cdb, 'SELECT * FROM course_lessons WHERE media_id = ? ORDER BY seq').all(mediaId)
      ) as Array<Record<string, any>>;

      const progRows = stmt(
        req.db,
        `SELECT lesson_id, last_mode, last_page, last_position_sec, completed, best_exam_score, last_studied_at
         FROM course_progress WHERE user_id = ? AND media_id = ?`
      ).all(userId, mediaId) as Array<Record<string, any>>;
      const progMap = new Map(progRows.map((r) => [r.lesson_id, r]));

      const lastStudied = [...progRows].sort((a, b) =>
        String(b.last_studied_at || '').localeCompare(String(a.last_studied_at || ''))
      )[0];

      const lessons = allLessons
        .filter((l) => {
          const pr = progMap.get(l.lesson_id);
          if (status === 'unread' && pr) return false;
          if (status === 'completed' && !pr?.completed) return false;
          if (status === 'exam' && !l.has_exam) return false;
          if (q && !String(l.title || '').toLowerCase().includes(q)) return false;
          return true;
        })
        .map((l) => {
          const snap = resolveCourseMedia(l.snapshot_local, l.snapshot_cdn, mode, localOk);
          const pr = progMap.get(l.lesson_id);
          return {
            lessonId: l.lesson_id,
            chapterId: l.chapter_id,
            seq: l.seq,
            title: l.title,
            bookType: l.book_type,
            audioSec: l.audio_sec,
            videoSec: l.video_sec,
            snapshotUrl: snap.url,
            snapshotFallbackUrl: snap.fallbackUrl,
            hasVideo: Boolean(l.has_video),
            hasAudio: Boolean(l.has_audio),
            hasBgAudio: Boolean(l.has_bg_audio),
            hasPages: Boolean(l.has_pages),
            hasPointReads: Boolean(l.has_point_reads),
            hasSrt: Boolean(l.has_srt),
            hasExam: Boolean(l.has_exam),
            pageCount: l.page_count,
            wordCount: l.word_count,
            examQuestionCount: l.exam_question_count,
            linkedBookId: l.linked_book_id || '',
            progress: pr
              ? {
                  lastMode: pr.last_mode,
                  lastPage: pr.last_page,
                  lastPositionSec: pr.last_position_sec,
                  completed: Boolean(pr.completed),
                  bestExamScore: pr.best_exam_score,
                }
              : null,
          };
        });

      const favRow = stmt(
        req.db,
        "SELECT 1 FROM course_favorites WHERE user_id = ? AND target_type = 'book' AND target_id = ?"
      ).get(userId, mediaId);
      const cover = resolveCourseMedia(book.coverLocal, book.coverCdn, mode, localOk);
      res.json({
        book: {
          mediaId: book.mediaId,
          title: book.title,
          sectionSlug: book.sectionSlug,
          sectionTitle: section?.title || '',
          collectionSlug: book.collectionSlug,
          collectionTitle: collection?.title || '',
          collectionIsSingle: Boolean(collection?.singleMediaId),
          skills: book.skills,
          promoHighlight: book.promoHighlight,
          dailyUsage: book.dailyUsage,
          coverUrl: cover.url,
          coverFallbackUrl: cover.fallbackUrl,
          lessonCount: book.lessonCount,
          studiedLessons: progRows.length,
          completedLessons: progRows.filter((r) => r.completed).length,
          isFavorite: Boolean(favRow),
          resumeLessonId: lastStudied?.lesson_id || allLessons[0]?.lesson_id || '',
        },
        chapters: chapters.map((c) => ({
          chapterId: c.chapter_id,
          seq: c.seq,
          title: c.title,
          lessonCount: c.lesson_count,
          linkedSeriesSlug: c.linked_series_slug || '',
        })),
        lessons,
      });
    })
  );

  router.get(
    '/books/:mediaId/words',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const ccat = getCourseCatalog(cdb);
      const mediaId = String(req.params.mediaId || '').trim();
      const chapter = String(req.query.chapter || '').trim();
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);

      const book = ccat.bookById.get(mediaId);
      if (!book) throw new AppError(404, 'COURSE_BOOK_NOT_FOUND', '课程书籍不存在');

      const cacheKey = `${mediaId}:${mode}:${localOk ? 1 : 0}:${chapter || 'all'}`;
      const etag = `W/"cw-${ccat.versionTag}-${cacheKey}"`;
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'private, max-age=300');
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }

      const sendWordsEntry = (entry: { jsonBuf: Buffer; brBuf?: Buffer; gzBuf?: Buffer }) => {
        const ae = String(req.headers['accept-encoding'] || '');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Vary', 'Accept-Encoding');
        if (/\bbr\b/i.test(ae)) {
          if (!entry.brBuf) entry.brBuf = zlib.brotliCompressSync(entry.jsonBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } });
          res.setHeader('Content-Encoding', 'br');
          res.setHeader('Content-Length', entry.brBuf.length);
          res.end(entry.brBuf);
          return;
        }
        if (/\bgzip\b/i.test(ae)) {
          if (!entry.gzBuf) entry.gzBuf = zlib.gzipSync(entry.jsonBuf, { level: 6 });
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Content-Length', entry.gzBuf.length);
          res.end(entry.gzBuf);
          return;
        }
        res.setHeader('Content-Length', entry.jsonBuf.length);
        res.end(entry.jsonBuf);
      };

      const cached = ccat.wordsCache.get(cacheKey);
      if (cached) {
        sendWordsEntry(cached);
        return;
      }

      const chapters = stmt(cdb, 'SELECT chapter_id, seq, title, lesson_count FROM course_chapters WHERE media_id = ? ORDER BY seq')
        .all(mediaId) as Array<Record<string, any>>;

      const rows = (
        chapter && chapter !== 'all'
          ? stmt(
              cdb,
              `SELECT l.lesson_id, l.chapter_id, l.seq, l.title, l.snapshot_local, l.snapshot_cdn, p.words_json
               FROM course_lessons l JOIN course_lesson_payloads p ON p.lesson_id = l.lesson_id
               WHERE l.media_id = ? AND l.chapter_id = ? AND l.word_count > 0 ORDER BY l.seq`
            ).all(mediaId, chapter)
          : stmt(
              cdb,
              `SELECT l.lesson_id, l.chapter_id, l.seq, l.title, l.snapshot_local, l.snapshot_cdn, p.words_json
               FROM course_lessons l JOIN course_lesson_payloads p ON p.lesson_id = l.lesson_id
               WHERE l.media_id = ? AND l.word_count > 0 ORDER BY l.seq`
            ).all(mediaId)
      ) as Array<Record<string, any>>;

      const seenChinese = new Map<string, string>();
      const lessons = rows
        .map((r) => {
          const words = parseJsonArr<any>(r.words_json)
            .filter((w) => w && w.word && w.chinese)
            .map((w) => {
              const zh = String(w.chinese || '').replace(/\r?\n+/g, '；').trim();
              if (zh) seenChinese.set(String(w.word).toLowerCase(), zh);
              return {
                word: String(w.word).trim(),
                phonetic: w.phonetic || '',
                chinese: zh,
                sample: w.sample || '',
                sampleCn: w.sampleCn || '',
                audio: resolveCourseMedia(w.audioLocal, w.audioCdn, mode, localOk),
                sampleAudio: resolveCourseMedia(w.sampleAudioLocal, w.sampleAudioCdn, mode, localOk),
                picture: resolveCourseMedia(w.pictureLocal, w.pictureCdn, mode, localOk),
              };
            });
          const snap = resolveCourseMedia(r.snapshot_local, r.snapshot_cdn, mode, localOk);
          return {
            lessonId: r.lesson_id,
            chapterId: r.chapter_id || '',
            seq: r.seq,
            title: r.title,
            snapshotUrl: snap.url,
            snapshotFallbackUrl: snap.fallbackUrl,
            words,
          };
        })
        .filter((l) => l.words.length > 0);

      if (seenChinese.size < 20) {
        const extra = stmt(cdb, "SELECT word, chinese FROM course_words_dict WHERE chinese != '' LIMIT 40")
          .all() as Array<{ word: string; chinese: string }>;
        for (const e of extra) {
          const k = String(e.word || '').toLowerCase();
          if (k && !seenChinese.has(k)) {
            seenChinese.set(k, String(e.chinese || '').replace(/\r?\n+/g, '；').trim());
          }
        }
      }

      const payload = {
        book: { mediaId: book.mediaId, title: book.title, sectionSlug: book.sectionSlug, collectionSlug: book.collectionSlug },
        chapters: chapters.map((c) => ({ chapterId: c.chapter_id, seq: c.seq, title: c.title, lessonCount: c.lesson_count })),
        lessons,
        distractorPool: Array.from(seenChinese.entries()).map(([word, chinese]) => ({ word, chinese })),
      };
      const entry = { etag, jsonBuf: Buffer.from(JSON.stringify(payload)) };
      lruSet(ccat.wordsCache, cacheKey, entry, 8);
      sendWordsEntry(entry);
    })
  );

  router.get(
    '/lessons/:lessonId',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const ccat = getCourseCatalog(cdb);
      const userId = req.authUser!.id;
      const lessonId = String(req.params.lessonId || '').trim();
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);

      const lesson = stmt(cdb, 'SELECT * FROM course_lessons WHERE lesson_id = ?').get(lessonId) as
        | Record<string, any>
        | undefined;
      if (!lesson) throw new AppError(404, 'LESSON_NOT_FOUND', '课时不存在');

      const book = ccat.bookById.get(lesson.media_id);
      if (!book) throw new AppError(404, 'COURSE_BOOK_NOT_FOUND', '课程教材不存在');
      const payload = stmt(cdb, 'SELECT * FROM course_lesson_payloads WHERE lesson_id = ?').get(lessonId) as
        | Record<string, any>
        | undefined;

      const prevLesson = stmt(
        cdb,
        'SELECT lesson_id, seq, title FROM course_lessons WHERE media_id = ? AND seq < ? ORDER BY seq DESC LIMIT 1'
      ).get(lesson.media_id, lesson.seq) as { lesson_id: string; seq: number; title: string } | undefined;
      const nextLesson = stmt(
        cdb,
        'SELECT lesson_id, seq, title FROM course_lessons WHERE media_id = ? AND seq > ? ORDER BY seq ASC LIMIT 1'
      ).get(lesson.media_id, lesson.seq) as { lesson_id: string; seq: number; title: string } | undefined;

      const pagesRaw = parseJsonArr<any>(payload?.pages_json);
      const pages = pagesRaw.map((p) => {
        const img = resolveCourseMedia(p.imageLocal, p.imageCdn, mode, localOk);
        return {
          page: p.page,
          imageUrl: img.url,
          imageFallbackUrl: img.fallbackUrl,
          en: p.en || '',
          cn: p.cn || '',
          start: p.start ?? null,
          end: p.end ?? null,
          pointReads: Array.isArray(p.pointReads) ? p.pointReads : [],
        };
      });

      const wordsRaw = parseJsonArr<any>(payload?.words_json);
      const words = wordsRaw.map((w) => ({
        word: w.word,
        phonetic: w.phonetic || '',
        chinese: w.chinese || '',
        sample: w.sample || '',
        sampleCn: w.sampleCn || '',
        phonics: Array.isArray(w.phonics) ? w.phonics : [],
        audio: resolveCourseMedia(w.audioLocal, w.audioCdn, mode, localOk),
        sampleAudio: resolveCourseMedia(w.sampleAudioLocal, w.sampleAudioCdn, mode, localOk),
        picture: resolveCourseMedia(w.pictureLocal, w.pictureCdn, mode, localOk),
      }));

      const prog = stmt(
        req.db,
        'SELECT last_mode, last_page, last_position_sec, completed, best_exam_score FROM course_progress WHERE user_id = ? AND lesson_id = ?'
      ).get(userId, lessonId) as Record<string, any> | undefined;

      res.json({
        mediaMode: mode,
        book: {
          mediaId: book.mediaId,
          title: book.title,
          sectionSlug: book.sectionSlug,
          collectionSlug: book.collectionSlug,
        },
        lesson: {
          lessonId: lesson.lesson_id,
          chapterId: lesson.chapter_id,
          seq: lesson.seq,
          title: lesson.title,
          bookType: lesson.book_type,
          audioSec: lesson.audio_sec,
          videoSec: lesson.video_sec,
          snapshot: resolveCourseMedia(lesson.snapshot_local, lesson.snapshot_cdn, mode, localOk),
          audio: resolveCourseMedia(lesson.audio_local, lesson.audio_cdn, mode, localOk),
          video: resolveCourseMedia(lesson.video_local, lesson.video_cdn, mode, localOk),
          bgAudio: resolveCourseMedia(lesson.bg_audio_local, lesson.bg_audio_cdn, mode, localOk),
          hasVideo: Boolean(lesson.has_video),
          hasAudio: Boolean(lesson.has_audio),
          hasBgAudio: Boolean(lesson.has_bg_audio),
          hasPages: Boolean(lesson.has_pages),
          hasPointReads: Boolean(lesson.has_point_reads),
          hasSrt: Boolean(lesson.has_srt),
          hasExam: Boolean(lesson.has_exam),
          examQuestionCount: lesson.exam_question_count,
          linkedBookId: lesson.linked_book_id || '',
          pages,
          srt: parseJsonArr<any>(payload?.srt_json),
          dubbingTimeline: parseJsonArr<any>(payload?.dubbing_json),
          words,
        },
        progress: prog
          ? {
              lastMode: prog.last_mode,
              lastPage: prog.last_page,
              lastPositionSec: prog.last_position_sec,
              completed: Boolean(prog.completed),
              bestExamScore: prog.best_exam_score,
            }
          : null,
        prevLesson: prevLesson ? { lessonId: prevLesson.lesson_id, title: prevLesson.title, seq: prevLesson.seq } : null,
        nextLesson: nextLesson ? { lessonId: nextLesson.lesson_id, title: nextLesson.title, seq: nextLesson.seq } : null,
      });
    })
  );

  router.get(
    '/search',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const qRaw = String(req.query.q || '').trim();
      const limit = Math.min(40, Math.max(1, Number(req.query.limit || 20) || 20));
      if (!qRaw) {
        res.json({ items: [], total: 0 });
        return;
      }
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);
      const safeTerms = qRaw
        .replace(/["'*():^]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `"${t}"*`)
        .join(' ');
      if (!safeTerms) {
        res.json({ items: [], total: 0 });
        return;
      }

      const hits = stmt(
        cdb,
        `SELECT lesson_id, media_id, collection_slug, section_slug, book_title, lesson_title,
                snippet(course_search_fts, 6, '', '', '…', 18) AS snippet
         FROM course_search_fts WHERE course_search_fts MATCH ? LIMIT ?`
      ).all(safeTerms, limit) as Array<Record<string, any>>;

      const lessonMetaMap = new Map<string, Record<string, any>>();
      if (hits.length > 0) {
        const ids = hits.map((h) => h.lesson_id);
        const ph = ids.map(() => '?').join(',');
        for (const l of cdb
          .prepare(`SELECT lesson_id, seq, snapshot_local, snapshot_cdn, has_video, has_pages, has_exam FROM course_lessons WHERE lesson_id IN (${ph})`)
          .all(...ids) as Array<Record<string, any>>) {
          lessonMetaMap.set(l.lesson_id, l);
        }
      }

      const items = hits.map((h) => {
        const l = lessonMetaMap.get(h.lesson_id);
        const snap = resolveCourseMedia(l?.snapshot_local, l?.snapshot_cdn, mode, localOk);
        return {
          lessonId: h.lesson_id,
          mediaId: h.media_id,
          collectionSlug: h.collection_slug,
          sectionSlug: h.section_slug,
          bookTitle: h.book_title,
          lessonTitle: h.lesson_title,
          seq: l?.seq || 0,
          snippet: h.snippet || '',
          snapshotUrl: snap.url,
          snapshotFallbackUrl: snap.fallbackUrl,
          hasVideo: Boolean(l?.has_video),
          hasPages: Boolean(l?.has_pages),
          hasExam: Boolean(l?.has_exam),
        };
      });
      res.json({ items, total: items.length });
    })
  );

  router.get(
    '/lessons/:lessonId/exam',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const ccat = getCourseCatalog(cdb);
      const lessonId = String(req.params.lessonId || '').trim();
      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);

      const examKey = `${lessonId}:${mode}:${localOk ? 1 : 0}`;
      let normalized = ccat.examCache.get(examKey);
      if (!normalized) {
        const row = stmt(cdb, 'SELECT primary_json, extra_json FROM course_exams WHERE lesson_id = ?').get(lessonId) as
          | Record<string, any>
          | undefined;
        if (!row) throw new AppError(404, 'EXAM_NOT_FOUND', '该课时暂无课后测验');
        const primaryRaw = row.primary_json ? JSON.parse(row.primary_json) : null;
        const extraRaw = row.extra_json ? JSON.parse(row.extra_json) : [];
        normalized = {
          primary: normalizeExamPayload(primaryRaw, mode, localOk),
          extras: Array.isArray(extraRaw)
            ? extraRaw.map((ex: any) => normalizeExamPayload(ex, mode, localOk)).filter(Boolean)
            : [],
        };
        lruSet(ccat.examCache, examKey, normalized, 64);
      }

      const prog = stmt(
        req.db,
        'SELECT best_exam_score, last_exam_at FROM course_progress WHERE user_id = ? AND lesson_id = ?'
      ).get(req.authUser!.id, lessonId) as { best_exam_score: number | null; last_exam_at: string | null } | undefined;

      res.json({
        lessonId,
        primary: normalized.primary,
        extras: normalized.extras,
        bestScore: prog?.best_exam_score ?? null,
        lastExamAt: prog?.last_exam_at ?? null,
      });
    })
  );

  return router;
}
