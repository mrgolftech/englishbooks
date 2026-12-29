import { Router } from 'express';
import { type CourseMediaMode } from '../config';
import { stmt } from '../db/stmtCache';
import { requireAdmin, requireAuth } from '../middleware/auth';
import {
  getCourseMediaMode,
  isLocalCourseMediaReady,
  setCourseMediaMode,
} from '../utils/courseMedia';
import { AppError, asyncHandler } from '../utils/errors';

const VALID_MODES = new Set(['read', 'video', 'songs', 'dub', 'exam']);
const VALID_FAV_TYPES = new Set(['collection', 'book', 'lesson']);

export function createCourseUserRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.put(
    '/course-progress/:lessonId',
    requireAuth,
    asyncHandler((req, res) => {
      const lessonId = String(req.params.lessonId || '').trim();
      if (!lessonId) throw new AppError(400, 'BAD_LESSON_ID', '无效的课时 ID');
      if (!req.coursesDb) throw new AppError(503, 'COURSES_UNAVAILABLE', '启蒙课程库尚未初始化');

      const lesson = req.coursesDb
        .prepare(
          `SELECT l.lesson_id, l.media_id, b.collection_slug
           FROM course_lessons l
           JOIN course_books b ON b.media_id = l.media_id
           WHERE l.lesson_id = ?`
        )
        .get(lessonId) as { lesson_id: string; media_id: string; collection_slug: string } | undefined;
      if (!lesson) throw new AppError(404, 'LESSON_NOT_FOUND', '课时不存在');

      const body = req.body || {};
      const lastMode = VALID_MODES.has(String(body.lastMode || '')) ? String(body.lastMode) : 'read';
      const lastPage = Math.max(0, Math.floor(Number(body.lastPage) || 0));
      const lastPositionSec = Math.max(0, Number(body.lastPositionSec) || 0);
      const completed = body.completed ? 1 : 0;
      const deltaDuration = Math.min(3600, Math.max(0, Math.floor(Number(body.durationDeltaSec) || 0)));

      stmt(
        req.db,
        `INSERT INTO course_progress (
           user_id, lesson_id, media_id, collection_slug, last_mode, last_page,
           last_position_sec, completed, study_count, total_duration_sec, last_studied_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
         ON CONFLICT(user_id, lesson_id) DO UPDATE SET
           last_mode = excluded.last_mode,
           last_page = excluded.last_page,
           last_position_sec = excluded.last_position_sec,
           completed = MAX(course_progress.completed, excluded.completed),
           study_count = course_progress.study_count + CASE WHEN excluded.completed = 1 AND course_progress.completed = 0 THEN 1 ELSE 0 END,
           total_duration_sec = course_progress.total_duration_sec + excluded.total_duration_sec,
           last_studied_at = datetime('now')`
      ).run(req.authUser!.id, lessonId, lesson.media_id, lesson.collection_slug, lastMode, lastPage, lastPositionSec, completed, deltaDuration);

      res.json({ ok: true, lessonId, mediaId: lesson.media_id, completed: Boolean(completed) });
    })
  );

  router.post(
    '/course-exam/:lessonId/submit',
    requireAuth,
    asyncHandler((req, res) => {
      const lessonId = String(req.params.lessonId || '').trim();
      if (!lessonId) throw new AppError(400, 'BAD_LESSON_ID', '无效的课时 ID');
      if (!req.coursesDb) throw new AppError(503, 'COURSES_UNAVAILABLE', '启蒙课程库尚未初始化');

      const lesson = req.coursesDb
        .prepare(
          `SELECT l.lesson_id, l.media_id, b.collection_slug
           FROM course_lessons l
           JOIN course_books b ON b.media_id = l.media_id
           WHERE l.lesson_id = ?`
        )
        .get(lessonId) as { lesson_id: string; media_id: string; collection_slug: string } | undefined;
      if (!lesson) throw new AppError(404, 'LESSON_NOT_FOUND', '课时不存在');

      const correctCount = Math.max(0, Math.floor(Number(req.body?.correctCount) || 0));
      const totalCount = Math.max(1, Math.floor(Number(req.body?.totalCount) || 1));
      const score = Math.min(100, Math.max(0, Math.round((correctCount / totalCount) * 100)));
      const completed = score >= 60 ? 1 : 0;

      stmt(
        req.db,
        `INSERT INTO course_progress (
           user_id, lesson_id, media_id, collection_slug, last_mode, completed,
           study_count, best_exam_score, last_exam_at, last_studied_at
         ) VALUES (?, ?, ?, ?, 'exam', ?, 1, ?, datetime('now'), datetime('now'))
         ON CONFLICT(user_id, lesson_id) DO UPDATE SET
           last_mode = 'exam',
           completed = MAX(course_progress.completed, excluded.completed),
           best_exam_score = CASE
             WHEN course_progress.best_exam_score IS NULL THEN excluded.best_exam_score
             ELSE MAX(course_progress.best_exam_score, excluded.best_exam_score)
           END,
           last_exam_at = datetime('now'),
           last_studied_at = datetime('now')`
      ).run(req.authUser!.id, lessonId, lesson.media_id, lesson.collection_slug, completed, score);

      const cur = stmt(
        req.db,
        'SELECT best_exam_score FROM course_progress WHERE user_id = ? AND lesson_id = ?'
      ).get(req.authUser!.id, lessonId) as { best_exam_score: number | null } | undefined;

      res.json({ ok: true, score, bestScore: cur?.best_exam_score ?? score, completed: Boolean(completed) });
    })
  );

  router.post(
    '/course-favorites',
    requireAuth,
    asyncHandler((req, res) => {
      const targetType = String(req.body?.targetType || '').trim();
      const targetId = String(req.body?.targetId || '').trim();
      if (!VALID_FAV_TYPES.has(targetType) || !targetId) {
        throw new AppError(400, 'BAD_FAVORITE', '无效的收藏目标');
      }
      stmt(
        req.db,
        `INSERT OR IGNORE INTO course_favorites (user_id, target_type, target_id) VALUES (?, ?, ?)`
      ).run(req.authUser!.id, targetType, targetId);
      res.json({ ok: true, isFavorite: true });
    })
  );

  router.delete(
    '/course-favorites/:targetType/:targetId',
    requireAuth,
    asyncHandler((req, res) => {
      const targetType = String(req.params.targetType || '').trim();
      const targetId = String(req.params.targetId || '').trim();
      if (!VALID_FAV_TYPES.has(targetType) || !targetId) {
        throw new AppError(400, 'BAD_FAVORITE', '无效的收藏目标');
      }
      stmt(
        req.db,
        `DELETE FROM course_favorites WHERE user_id = ? AND target_type = ? AND target_id = ?`
      ).run(req.authUser!.id, targetType, targetId);
      res.json({ ok: true, isFavorite: false });
    })
  );

  return router;
}

export function createCourseAdminRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);

  router.get(
    '/course-settings',
    asyncHandler((req, res) => {
      const mode = getCourseMediaMode(req.db);
      const localReady = isLocalCourseMediaReady(req.courseMediaDir);
      const coursesDbReady = Boolean(req.coursesDb);
      const counts = req.coursesDb
        ? (req.coursesDb
            .prepare(
              `SELECT
                (SELECT COUNT(*) FROM course_sections) AS sections,
                (SELECT COUNT(*) FROM course_collections) AS collections,
                (SELECT COUNT(*) FROM course_books) AS books,
                (SELECT COUNT(*) FROM course_lessons) AS lessons`
            )
            .get() as Record<string, number>)
        : { sections: 0, collections: 0, books: 0, lessons: 0 };
      res.json({ mode, localReady, coursesDbReady, courseMediaDir: req.courseMediaDir, counts });
    })
  );

  router.put(
    '/course-settings',
    asyncHandler((req, res) => {
      const mode = String(req.body?.mode || '').trim().toLowerCase() as CourseMediaMode;
      if (mode !== 'cdn' && mode !== 'local' && mode !== 'hybrid') {
        throw new AppError(400, 'BAD_MEDIA_MODE', '媒体源模式仅支持 cdn / local / hybrid');
      }
      if (mode === 'local' && !isLocalCourseMediaReady(req.courseMediaDir)) {
        throw new AppError(400, 'LOCAL_MEDIA_MISSING', '本机离线媒体目录不可用，无法切换到纯本地模式');
      }
      setCourseMediaMode(req.db, mode, req.authUser!.id);
      res.json({ ok: true, mode });
    })
  );

  router.post(
    '/course-cdn-probe',
    asyncHandler(async (req, res) => {
      if (!req.coursesDb) {
        res.json({ results: [] });
        return;
      }
      const samples = new Map<string, string>();
      const queries = [
        "SELECT cover_cdn AS u FROM course_books WHERE cover_cdn LIKE 'https://%'",
        "SELECT snapshot_cdn AS u FROM course_lessons WHERE snapshot_cdn LIKE 'https://%' LIMIT 200",
        "SELECT audio_cdn AS u FROM course_lessons WHERE audio_cdn LIKE 'https://%' LIMIT 200",
        "SELECT video_cdn AS u FROM course_lessons WHERE video_cdn LIKE 'https://%' LIMIT 200",
        "SELECT audio_cdn AS u FROM course_words_dict WHERE audio_cdn LIKE 'https://%' LIMIT 200",
      ];
      for (const q of queries) {
        for (const r of req.coursesDb.prepare(q).all() as Array<{ u: string }>) {
          try {
            const host = new URL(r.u).host;
            if (!samples.has(host)) samples.set(host, r.u);
          } catch {
            // ignore malformed
          }
        }
      }

      const results = await Promise.all(
        Array.from(samples.entries()).map(async ([host, url]) => {
          const t0 = Date.now();
          const ac = new AbortController();
          const timer = setTimeout(() => ac.abort(), 5000);
          try {
            const resp = await fetch(url, { method: 'HEAD', signal: ac.signal });
            return { host, ok: resp.ok, status: resp.status, latencyMs: Date.now() - t0 };
          } catch (err: any) {
            return { host, ok: false, status: 0, latencyMs: Date.now() - t0, error: err?.name === 'AbortError' ? '超时' : '网络不可达' };
          } finally {
            clearTimeout(timer);
          }
        })
      );
      results.sort((a, b) => a.host.localeCompare(b.host));
      res.json({ probedAt: new Date().toISOString(), results });
    })
  );

  return router;
}
