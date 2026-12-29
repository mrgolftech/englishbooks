import { Router } from 'express';
import type Database from 'better-sqlite3';
import { stmt } from '../db/stmtCache';
import { requireAuth } from '../middleware/auth';
import {
  getCourseMediaMode,
  isLocalCourseMediaReady,
  resolveCourseMedia,
} from '../utils/courseMedia';
import { normalizeExamPayload } from '../utils/examSanitizer';
import { AppError, asyncHandler } from '../utils/errors';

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
      const userId = req.authUser!.id;
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);

      const sections = cdb
        .prepare('SELECT * FROM course_sections ORDER BY sort_order')
        .all() as Array<Record<string, any>>;

      const progRows = stmt(
        req.db,
        `SELECT lesson_id, media_id, collection_slug, last_mode, last_page, last_position_sec, completed, last_studied_at
         FROM course_progress WHERE user_id = ? ORDER BY last_studied_at DESC LIMIT 3`
      ).all(userId) as Array<Record<string, any>>;

      const recent: Array<Record<string, any>> = [];
      for (const p of progRows) {
        const meta = cdb
          .prepare(
            `SELECT l.lesson_id, l.title AS lesson_title, l.seq, l.media_id, l.snapshot_local, l.snapshot_cdn,
                    b.title AS book_title, b.cover_local, b.cover_cdn, b.section_slug, b.collection_slug
             FROM course_lessons l JOIN course_books b ON b.media_id = l.media_id
             WHERE l.lesson_id = ?`
          )
          .get(p.lesson_id) as Record<string, any> | undefined;
        if (!meta) continue;
        const cover = resolveCourseMedia(
          meta.snapshot_local || meta.cover_local,
          meta.snapshot_cdn || meta.cover_cdn,
          mode,
          localOk
        );
        recent.push({
          lessonId: meta.lesson_id,
          mediaId: meta.media_id,
          collectionSlug: meta.collection_slug,
          sectionSlug: meta.section_slug,
          bookTitle: meta.book_title,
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

      const totals = cdb
        .prepare(
          `SELECT COUNT(*) AS books, COALESCE(SUM(lesson_count), 0) AS lessons FROM course_books`
        )
        .get() as { books: number; lessons: number };

      const todayRows = stmt(
        req.db,
        `SELECT media_id, COALESCE(SUM(total_duration_sec), 0) AS sec, COUNT(*) AS cnt
         FROM course_progress
         WHERE user_id = ? AND date(last_studied_at, '+8 hours') = date('now', '+8 hours')
         GROUP BY media_id`
      ).all(userId) as Array<{ media_id: string; sec: number; cnt: number }>;

      const todayRead = stmt(
        req.db,
        `SELECT COALESCE(SUM(total_duration_sec), 0) AS sec, COUNT(*) AS cnt
         FROM reading_progress
         WHERE user_id = ? AND date(last_read_at, '+8 hours') = date('now', '+8 hours')`
      ).get(userId) as { sec: number; cnt: number } | undefined;

      const todayLoop = { listenSec: 0, watchSec: 0, readSec: 0, phonicsSec: 0, speakSec: 0, totalSec: 0, lessonsToday: 0 };
      for (const tr of todayRows) {
        const bMeta = cdb.prepare('SELECT section_slug FROM course_books WHERE media_id = ?').get(tr.media_id) as
          | { section_slug: string }
          | undefined;
        const sec = Number(tr.sec) || 0;
        todayLoop.totalSec += sec;
        todayLoop.lessonsToday += Number(tr.cnt) || 0;
        switch (bMeta?.section_slug) {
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
        totals,
        todayLoop,
        sections: sections.map((s) => ({
          slug: s.slug,
          title: s.title,
          subtitle: s.subtitle,
          loopTag: s.loop_tag,
          collectionCount: s.collection_count,
          bookCount: s.book_count,
          lessonCount: s.lesson_count,
        })),
        recent,
      });
    })
  );

  router.get(
    '/collections',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const userId = req.authUser!.id;
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);

      const section = String(req.query.section || 'all').trim();
      const age = String(req.query.age || 'all').trim();
      const role = String(req.query.role || 'all').trim();
      const q = String(req.query.q || '').trim().toLowerCase();

      const rows = (
        section && section !== 'all'
          ? cdb.prepare('SELECT * FROM course_collections WHERE section_slug = ? ORDER BY sort_order').all(section)
          : cdb.prepare(`
              SELECT c.* FROM course_collections c
              JOIN course_sections s ON s.slug = c.section_slug
              ORDER BY s.sort_order, c.sort_order
            `).all()
      ) as Array<Record<string, any>>;

      const progRows = stmt(
        req.db,
        `SELECT collection_slug, COUNT(*) AS studied, SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS done
         FROM course_progress WHERE user_id = ? GROUP BY collection_slug`
      ).all(userId) as Array<{ collection_slug: string; studied: number; done: number }>;
      const progMap = new Map(progRows.map((r) => [r.collection_slug, r]));

      const favRows = stmt(
        req.db,
        "SELECT target_id FROM course_favorites WHERE user_id = ? AND target_type = 'collection'"
      ).all(userId) as Array<{ target_id: string }>;
      const favSet = new Set(favRows.map((r) => r.target_id));

      const items = rows
        .filter((r) => {
          const ages = parseJsonArr<string>(r.age_tracks_json);
          if (age !== 'all' && !ages.includes(age)) return false;
          if (role !== 'all' && r.role !== role) return false;
          if (q && !`${r.title} ${r.subtitle}`.toLowerCase().includes(q)) return false;
          return true;
        })
        .map((r) => {
          const cover = resolveCourseMedia(r.cover_local, r.cover_cdn, mode, localOk);
          const pr = progMap.get(r.slug);
          return {
            slug: r.slug,
            sectionSlug: r.section_slug,
            title: r.title,
            subtitle: r.subtitle,
            role: r.role,
            ageTracks: parseJsonArr<string>(r.age_tracks_json),
            skills: parseJsonArr<string>(r.skills_json),
            stepLabel: r.step_label,
            coverUrl: cover.url,
            coverFallbackUrl: cover.fallbackUrl,
            bookCount: r.book_count,
            lessonCount: r.lesson_count,
            videoCount: r.video_count,
            pointReadCount: r.point_read_count,
            dubbingCount: r.dubbing_count,
            examCount: r.exam_count,
            singleMediaId: r.single_media_id || '',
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
      const cdb = requireCoursesDb(req.coursesDb);
      const userId = req.authUser!.id;
      const slug = String(req.params.slug || '').trim();
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);

      const col = cdb.prepare('SELECT * FROM course_collections WHERE slug = ?').get(slug) as
        | Record<string, any>
        | undefined;
      if (!col) throw new AppError(404, 'COLLECTION_NOT_FOUND', '课程合集不存在');

      const section = cdb.prepare('SELECT slug, title FROM course_sections WHERE slug = ?').get(col.section_slug) as
        | { slug: string; title: string }
        | undefined;
      const books = cdb
        .prepare('SELECT * FROM course_books WHERE collection_slug = ? ORDER BY sort_order')
        .all(slug) as Array<Record<string, any>>;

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

      const cover = resolveCourseMedia(col.cover_local, col.cover_cdn, mode, localOk);
      res.json({
        collection: {
          slug: col.slug,
          sectionSlug: col.section_slug,
          sectionTitle: section?.title || '',
          title: col.title,
          subtitle: col.subtitle,
          role: col.role,
          ageTracks: parseJsonArr<string>(col.age_tracks_json),
          stepLabel: col.step_label,
          coverUrl: cover.url,
          coverFallbackUrl: cover.fallbackUrl,
          bookCount: col.book_count,
          lessonCount: col.lesson_count,
        },
        books: books.map((b) => {
          const c = resolveCourseMedia(b.cover_local, b.cover_cdn, mode, localOk);
          const pr = progMap.get(b.media_id);
          return {
            mediaId: b.media_id,
            title: b.title,
            skills: parseJsonArr<string>(b.skills_json),
            promoHighlight: b.promo_highlight,
            dailyUsage: b.daily_usage,
            coverUrl: c.url,
            coverFallbackUrl: c.fallbackUrl,
            chapterCount: b.chapter_count,
            lessonCount: b.lesson_count,
            videoCount: b.video_count,
            audioCount: b.audio_count,
            pointReadCount: b.point_read_count,
            dubbingCount: b.dubbing_count,
            wordCount: b.word_count,
            examCount: b.exam_count,
            studiedLessons: pr?.studied || 0,
            completedLessons: pr?.done || 0,
            isFavorite: favSet.has(b.media_id),
          };
        }),
      });
    })
  );

  router.get(
    '/books/:mediaId',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const userId = req.authUser!.id;
      const mediaId = String(req.params.mediaId || '').trim();
      const chapterId = String(req.query.chapter || 'all').trim();
      const status = String(req.query.status || 'all').trim();
      const q = String(req.query.q || '').trim().toLowerCase();
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);

      const book = cdb.prepare('SELECT * FROM course_books WHERE media_id = ?').get(mediaId) as
        | Record<string, any>
        | undefined;
      if (!book) throw new AppError(404, 'COURSE_BOOK_NOT_FOUND', '课程教材不存在');

      const collection = cdb
        .prepare('SELECT slug, title, section_slug, single_media_id FROM course_collections WHERE slug = ?')
        .get(book.collection_slug) as Record<string, any> | undefined;
      const section = cdb
        .prepare('SELECT slug, title FROM course_sections WHERE slug = ?')
        .get(book.section_slug) as { slug: string; title: string } | undefined;
      const chapters = cdb
        .prepare('SELECT * FROM course_chapters WHERE media_id = ? ORDER BY seq')
        .all(mediaId) as Array<Record<string, any>>;

      const allLessons = (
        chapterId && chapterId !== 'all'
          ? cdb.prepare('SELECT * FROM course_lessons WHERE media_id = ? AND chapter_id = ? ORDER BY seq').all(mediaId, chapterId)
          : cdb.prepare('SELECT * FROM course_lessons WHERE media_id = ? ORDER BY seq').all(mediaId)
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
      const cover = resolveCourseMedia(book.cover_local, book.cover_cdn, mode, localOk);
      res.json({
        book: {
          mediaId: book.media_id,
          title: book.title,
          sectionSlug: book.section_slug,
          sectionTitle: section?.title || '',
          collectionSlug: book.collection_slug,
          collectionTitle: collection?.title || '',
          collectionIsSingle: Boolean(collection?.single_media_id),
          skills: parseJsonArr<string>(book.skills_json),
          promoHighlight: book.promo_highlight,
          dailyUsage: book.daily_usage,
          coverUrl: cover.url,
          coverFallbackUrl: cover.fallbackUrl,
          lessonCount: book.lesson_count,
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
      const mediaId = String(req.params.mediaId || '').trim();
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);

      const book = cdb
        .prepare('SELECT media_id, title, section_slug, collection_slug FROM course_books WHERE media_id = ?')
        .get(mediaId) as Record<string, any> | undefined;
      if (!book) throw new AppError(404, 'COURSE_BOOK_NOT_FOUND', '课程书籍不存在');

      const chapters = cdb
        .prepare('SELECT chapter_id, seq, title, lesson_count FROM course_chapters WHERE media_id = ? ORDER BY seq')
        .all(mediaId) as Array<Record<string, any>>;

      const rows = cdb
        .prepare(
          `SELECT l.lesson_id, l.chapter_id, l.seq, l.title, l.snapshot_local, l.snapshot_cdn, p.words_json
           FROM course_lessons l
           JOIN course_lesson_payloads p ON p.lesson_id = l.lesson_id
           WHERE l.media_id = ? AND l.word_count > 0
           ORDER BY l.seq`
        )
        .all(mediaId) as Array<Record<string, any>>;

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
        const extra = cdb
          .prepare("SELECT word, chinese FROM course_words_dict WHERE chinese != '' LIMIT 40")
          .all() as Array<{ word: string; chinese: string }>;
        for (const e of extra) {
          const k = String(e.word || '').toLowerCase();
          if (k && !seenChinese.has(k)) {
            seenChinese.set(k, String(e.chinese || '').replace(/\r?\n+/g, '；').trim());
          }
        }
      }

      res.json({
        book: {
          mediaId: book.media_id,
          title: book.title,
          sectionSlug: book.section_slug,
          collectionSlug: book.collection_slug,
        },
        chapters: chapters.map((c) => ({
          chapterId: c.chapter_id,
          seq: c.seq,
          title: c.title,
          lessonCount: c.lesson_count,
        })),
        lessons,
        distractorPool: Array.from(seenChinese.entries()).map(([word, chinese]) => ({ word, chinese })),
      });
    })
  );

  router.get(
    '/lessons/:lessonId',
    asyncHandler((req, res) => {
      const cdb = requireCoursesDb(req.coursesDb);
      const userId = req.authUser!.id;
      const lessonId = String(req.params.lessonId || '').trim();
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);

      const lesson = cdb.prepare('SELECT * FROM course_lessons WHERE lesson_id = ?').get(lessonId) as
        | Record<string, any>
        | undefined;
      if (!lesson) throw new AppError(404, 'LESSON_NOT_FOUND', '课时不存在');

      const book = cdb
        .prepare('SELECT media_id, title, section_slug, collection_slug FROM course_books WHERE media_id = ?')
        .get(lesson.media_id) as Record<string, any>;
      const payload = cdb
        .prepare('SELECT * FROM course_lesson_payloads WHERE lesson_id = ?')
        .get(lessonId) as Record<string, any> | undefined;

      const siblings = cdb
        .prepare('SELECT lesson_id, seq, title FROM course_lessons WHERE media_id = ? ORDER BY seq')
        .all(lesson.media_id) as Array<{ lesson_id: string; seq: number; title: string }>;
      const curIdx = siblings.findIndex((s) => s.lesson_id === lessonId);
      const prevLesson = curIdx > 0 ? siblings[curIdx - 1] : null;
      const nextLesson = curIdx >= 0 && curIdx < siblings.length - 1 ? siblings[curIdx + 1] : null;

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
          mediaId: book.media_id,
          title: book.title,
          sectionSlug: book.section_slug,
          collectionSlug: book.collection_slug,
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
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);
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

      const hits = cdb
        .prepare(
          `SELECT lesson_id, media_id, collection_slug, section_slug, book_title, lesson_title,
                  snippet(course_search_fts, 6, '', '', '…', 18) AS snippet
           FROM course_search_fts WHERE course_search_fts MATCH ? LIMIT ?`
        )
        .all(safeTerms, limit) as Array<Record<string, any>>;

      const items = hits.map((h) => {
        const l = cdb
          .prepare('SELECT seq, snapshot_local, snapshot_cdn, has_video, has_pages, has_exam FROM course_lessons WHERE lesson_id = ?')
          .get(h.lesson_id) as Record<string, any> | undefined;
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
      const lessonId = String(req.params.lessonId || '').trim();
      const mode = getCourseMediaMode(req.db);
      const localOk = isLocalCourseMediaReady(req.courseMediaDir);

      const row = cdb.prepare('SELECT * FROM course_exams WHERE lesson_id = ?').get(lessonId) as
        | Record<string, any>
        | undefined;
      if (!row) throw new AppError(404, 'EXAM_NOT_FOUND', '该课时暂无课后测验');

      const primaryRaw = row.primary_json ? JSON.parse(row.primary_json) : null;
      const extraRaw = row.extra_json ? JSON.parse(row.extra_json) : [];
      const primary = normalizeExamPayload(primaryRaw, mode, localOk);
      const extras = Array.isArray(extraRaw)
        ? extraRaw.map((ex: any) => normalizeExamPayload(ex, mode, localOk)).filter(Boolean)
        : [];

      const prog = stmt(
        req.db,
        'SELECT best_exam_score, last_exam_at FROM course_progress WHERE user_id = ? AND lesson_id = ?'
      ).get(req.authUser!.id, lessonId) as { best_exam_score: number | null; last_exam_at: string | null } | undefined;

      res.json({
        lessonId,
        primary,
        extras,
        bestScore: prog?.best_exam_score ?? null,
        lastExamAt: prog?.last_exam_at ?? null,
      });
    })
  );

  return router;
}
