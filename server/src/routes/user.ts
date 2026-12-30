import { Router } from 'express';
import { getCatalog } from '../db/catalogCache';
import { stmt } from '../db/stmtCache';
import { flushDeviceTouches, invalidateAuthDevice, requireAuth } from '../middleware/auth';
import { getCourseMediaCtx, resolveCourseMedia } from '../utils/courseMedia';
import { resolveEffectiveMaxDevices } from '../utils/devices';
import { AppError, asyncHandler } from '../utils/errors';
import { cstDayStartUtc } from '../utils/sql';

const VALID_THEMES = new Set(['light', 'dark', 'system']);
const VALID_LAYOUTS = new Set(['auto', 'single', 'spread']);
const VALID_CAPTIONS = new Set(['bilingual', 'en', 'off']);
const VALID_TRACKS = new Set(['dub', 'anim']);
const VALID_COVERS = new Set(['flat', 'printed']);

function mapPref(p: any) {
  return {
    theme: p.theme,
    layoutMode: p.layout_mode,
    captionMode: p.caption_mode,
    defaultTrack: p.default_track,
    playbackRate: p.playback_rate,
    autoTurnPage: p.auto_turn_page === 1,
    coverStyle: p.cover_style,
  };
}

function mapProgress(r: any) {
  return {
    bookId: r.book_id,
    lastPage: r.last_page,
    lastTrack: r.last_track,
    lastPositionSec: r.last_position_sec,
    completed: r.completed === 1,
    readCount: r.read_count,
    totalDurationSec: r.total_duration_sec,
    lastReadAt: r.last_read_at,
  };
}

export function createUserRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/preferences',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      stmt(req.db, 'INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)').run(uid);
      const pref = stmt(req.db, 'SELECT * FROM user_preferences WHERE user_id = ?').get(uid) as any;
      res.json({ preferences: mapPref(pref) });
    })
  );

  router.put(
    '/preferences',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      stmt(req.db, 'INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)').run(uid);
      const cur = stmt(req.db, 'SELECT * FROM user_preferences WHERE user_id = ?').get(uid) as any;
      const b = req.body || {};

      const theme = VALID_THEMES.has(b.theme) ? b.theme : cur.theme;
      const layoutMode = VALID_LAYOUTS.has(b.layoutMode) ? b.layoutMode : cur.layout_mode;
      const captionMode = VALID_CAPTIONS.has(b.captionMode) ? b.captionMode : cur.caption_mode;
      const defaultTrack = VALID_TRACKS.has(b.defaultTrack) ? b.defaultTrack : cur.default_track;
      const coverStyle = VALID_COVERS.has(b.coverStyle) ? b.coverStyle : cur.cover_style;
      const rateNum = Number(b.playbackRate);
      const playbackRate = Number.isFinite(rateNum) && rateNum >= 0.5 && rateNum <= 2.0 ? rateNum : cur.playback_rate;
      const autoTurnPage = typeof b.autoTurnPage === 'boolean' ? (b.autoTurnPage ? 1 : 0) : cur.auto_turn_page;

      stmt(
        req.db,
        `UPDATE user_preferences
         SET theme = ?, layout_mode = ?, caption_mode = ?, default_track = ?,
             playback_rate = ?, auto_turn_page = ?, cover_style = ?, updated_at = datetime('now')
         WHERE user_id = ?`
      ).run(theme, layoutMode, captionMode, defaultTrack, playbackRate, autoTurnPage, coverStyle, uid);

      res.json({
        preferences: { theme, layoutMode, captionMode, defaultTrack, playbackRate, autoTurnPage: autoTurnPage === 1, coverStyle },
      });
    })
  );

  router.get(
    '/progress/:bookId',
    asyncHandler((req, res) => {
      const row = stmt(req.db, 'SELECT * FROM reading_progress WHERE user_id = ? AND book_id = ?').get(
        req.authUser!.id,
        req.params.bookId
      ) as any;
      res.json({ progress: row ? mapProgress(row) : null });
    })
  );

  router.put(
    '/progress/:bookId',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      const bookId = String(req.params.bookId || '').trim();
      if (!getCatalog(req.db).bookById.has(bookId)) throw new AppError(404, 'BOOK_NOT_FOUND', '绘本不存在');

      const b = req.body || {};
      const lastPage = Math.max(0, Math.floor(Number(b.lastPage || 0) || 0));
      const lastTrack = b.lastTrack === 'anim' ? 'anim' : 'dub';
      const lastPositionSec = Math.max(0, Number(b.lastPositionSec || 0) || 0);
      const completed = b.completed ? 1 : 0;
      const addDurationSec = Math.min(3600, Math.max(0, Math.floor(Number(b.addDurationSec || 0) || 0)));

      stmt(
        req.db,
        `INSERT INTO reading_progress (user_id, book_id, last_page, last_track, last_position_sec, completed, read_count, total_duration_sec, last_read_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
         ON CONFLICT(user_id, book_id) DO UPDATE SET
           last_page = excluded.last_page,
           last_track = excluded.last_track,
           last_position_sec = excluded.last_position_sec,
           completed = CASE WHEN reading_progress.completed = 1 OR excluded.completed = 1 THEN 1 ELSE 0 END,
           read_count = reading_progress.read_count + CASE WHEN excluded.completed = 1 AND reading_progress.completed = 0 THEN 1 ELSE 0 END,
           total_duration_sec = reading_progress.total_duration_sec + excluded.total_duration_sec,
           last_read_at = datetime('now')`
      ).run(uid, bookId, lastPage, lastTrack, lastPositionSec, completed, addDurationSec);

      const updated = stmt(req.db, 'SELECT * FROM reading_progress WHERE user_id = ? AND book_id = ?').get(uid, bookId) as any;
      res.json({ progress: mapProgress(updated) });
    })
  );

  router.get(
    '/recent',
    asyncHandler((req, res) => {
      const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10) || 10));
      const catalog = getCatalog(req.db);
      const rows = stmt(
        req.db,
        'SELECT book_id, last_page, last_track, completed, last_read_at FROM reading_progress WHERE user_id = ? ORDER BY last_read_at DESC LIMIT ?'
      ).all(req.authUser!.id, limit) as any[];

      res.json({
        items: rows
          .map((r) => {
            const b = catalog.bookById.get(r.book_id);
            if (!b) return null;
            return {
              bookId: b.id,
              title: b.title,
              seriesSlug: b.seriesSlug,
              seriesTitle: b.seriesTitle,
              number: b.number,
              coverPath: b.coverPath,
              pageCount: b.pageCount,
              lastPage: r.last_page,
              lastTrack: r.last_track,
              completed: r.completed === 1,
              lastReadAt: r.last_read_at,
            };
          })
          .filter(Boolean),
      });
    })
  );

  router.get(
    '/stats',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      const s = stmt(
        req.db,
        `SELECT
           (SELECT COUNT(*) FROM reading_progress WHERE user_id = ?) AS started_books,
           (SELECT COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) FROM reading_progress WHERE user_id = ?) AS completed_books,
           (SELECT COALESCE(SUM(total_duration_sec), 0) FROM reading_progress WHERE user_id = ?) AS total_duration_sec,
           (SELECT COUNT(*) FROM favorites WHERE user_id = ?) AS favorite_books,
           (SELECT COUNT(DISTINCT lower(ni.word)) FROM notebook_items ni JOIN notebooks n ON n.id = ni.notebook_id WHERE n.user_id = ?) AS vocab_count,
           (SELECT COUNT(*) FROM review_states WHERE user_id = ? AND next_review_at <= datetime('now')) AS due_count,
           (SELECT COUNT(*) FROM review_logs WHERE user_id = ?) AS total_reviews`
      ).get(uid, uid, uid, uid, uid, uid, uid) as any;

      const activeDays = stmt(
        req.db,
        `SELECT COUNT(*) AS c FROM (
           SELECT DISTINCT date(dt, '+8 hours') AS d FROM (
             SELECT last_read_at AS dt FROM reading_progress WHERE user_id = ?
             UNION ALL
             SELECT reviewed_at AS dt FROM review_logs WHERE user_id = ?
             UNION ALL
             SELECT last_studied_at AS dt FROM course_progress WHERE user_id = ?
           ) WHERE dt IS NOT NULL LIMIT 365
         )`
      ).get(uid, uid, uid) as { c: number };

      const cs = stmt(
        req.db,
        `SELECT
           COUNT(*) AS started_lessons,
           COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) AS completed_lessons,
           COALESCE(SUM(total_duration_sec), 0) AS total_duration_sec,
           COALESCE(SUM(CASE WHEN best_exam_score IS NOT NULL THEN 1 ELSE 0 END), 0) AS exams_taken,
           COALESCE(SUM(CASE WHEN best_exam_score >= 60 THEN 1 ELSE 0 END), 0) AS exams_passed
         FROM course_progress WHERE user_id = ?`
      ).get(uid) as any;

      const courseRecentRaw = stmt(
        req.db,
        `SELECT lesson_id, media_id, last_mode, completed, best_exam_score, last_studied_at
         FROM course_progress WHERE user_id = ? ORDER BY last_studied_at DESC LIMIT 8`
      ).all(uid) as Array<Record<string, any>>;

      const { mode: mediaMode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);
      const recentMetaMap = new Map<string, Record<string, any>>();
      if (req.coursesDb && courseRecentRaw.length > 0) {
        const ids = courseRecentRaw.map((r) => r.lesson_id);
        const ph = ids.map(() => '?').join(',');
        for (const m of req.coursesDb
          .prepare(
            `SELECT l.lesson_id, l.title AS lesson_title, l.seq, l.snapshot_local, l.snapshot_cdn,
                    b.title AS book_title, b.cover_local, b.cover_cdn
             FROM course_lessons l JOIN course_books b ON b.media_id = l.media_id
             WHERE l.lesson_id IN (${ph})`
          )
          .all(...ids) as Array<Record<string, any>>) {
          recentMetaMap.set(m.lesson_id, m);
        }
      }

      const courseRecent = courseRecentRaw.map((r) => {
        const meta = recentMetaMap.get(r.lesson_id);
        const snap = resolveCourseMedia(
          meta?.snapshot_local || meta?.cover_local || '',
          meta?.snapshot_cdn || meta?.cover_cdn || '',
          mediaMode,
          localOk
        );
        return {
          lessonId: r.lesson_id,
          mediaId: r.media_id,
          bookTitle: meta?.book_title || r.media_id,
          lessonTitle: meta?.lesson_title || r.lesson_id,
          seq: meta?.seq || 0,
          snapshotUrl: snap.url,
          snapshotFallbackUrl: snap.fallbackUrl,
          lastMode: r.last_mode,
          completed: r.completed === 1,
          bestExamScore: r.best_exam_score,
          lastStudiedAt: r.last_studied_at,
        };
      });

      const weekStartUtc = cstDayStartUtc(6);
      const dayRows = stmt(
        req.db,
        `SELECT d, SUM(sec) AS sec, COUNT(*) AS cnt FROM (
           SELECT date(last_studied_at, '+8 hours') AS d, total_duration_sec AS sec
           FROM course_progress WHERE user_id = ? AND last_studied_at >= ?
           UNION ALL
           SELECT date(last_read_at, '+8 hours') AS d, total_duration_sec AS sec
           FROM reading_progress WHERE user_id = ? AND last_read_at >= ?
         ) GROUP BY d`
      ).all(uid, weekStartUtc, uid, weekStartUtc) as Array<{ d: string; sec: number; cnt: number }>;
      const dayMap = new Map(dayRows.map((x) => [x.d, x]));
      const weekLabels = ['日', '一', '二', '三', '四', '五', '六'];
      const dailyTrend: Array<{ date: string; label: string; mins: number; count: number; isToday: boolean }> = [];
      const cstNowMs = Date.now() + 8 * 3600 * 1000;
      for (let i = 6; i >= 0; i -= 1) {
        const dt = new Date(cstNowMs - i * 86400 * 1000);
        const y = dt.getUTCFullYear();
        const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(dt.getUTCDate()).padStart(2, '0');
        const key = `${y}-${m}-${dd}`;
        const hit = dayMap.get(key);
        dailyTrend.push({
          date: key,
          label: i === 0 ? '今日' : `周${weekLabels[dt.getUTCDay()]}`,
          mins: hit ? Math.max(hit.cnt > 0 ? 1 : 0, Math.round((hit.sec || 0) / 60)) : 0,
          count: hit?.cnt || 0,
          isToday: i === 0,
        });
      }

      res.json({
        stats: {
          startedBooks: s.started_books,
          completedBooks: s.completed_books,
          totalDurationSec: s.total_duration_sec,
          favoriteBooks: s.favorite_books,
          vocabCount: s.vocab_count,
          dueReviewCount: s.due_count,
          totalReviews: s.total_reviews,
          activeDaysCount: activeDays.c,
        },
        courseStats: {
          startedLessons: cs?.started_lessons || 0,
          completedLessons: cs?.completed_lessons || 0,
          totalDurationSec: cs?.total_duration_sec || 0,
          examsTaken: cs?.exams_taken || 0,
          examsPassed: cs?.exams_passed || 0,
          recent: courseRecent,
        },
        dailyTrend,
      });
    })
  );

  router.get(
    '/favorites',
    asyncHandler((req, res) => {
      const catalog = getCatalog(req.db);
      const rows = stmt(
        req.db,
        `SELECT f.book_id, f.created_at, rp.last_page, rp.completed
         FROM favorites f
         LEFT JOIN reading_progress rp ON rp.book_id = f.book_id AND rp.user_id = f.user_id
         WHERE f.user_id = ?
         ORDER BY f.created_at DESC`
      ).all(req.authUser!.id) as any[];

      res.json({
        items: rows
          .map((r) => {
            const b = catalog.bookById.get(r.book_id);
            if (!b) return null;
            return {
              id: b.id,
              seriesSlug: b.seriesSlug,
              seriesTitle: b.seriesTitle,
              number: b.number,
              title: b.title,
              mission: b.mission,
              coverPath: b.coverPath,
              pageCount: b.pageCount,
              favoritedAt: r.created_at,
              lastPage: r.last_page ?? 0,
              completed: r.completed === 1,
            };
          })
          .filter(Boolean),
      });
    })
  );

  router.post(
    '/favorites/:bookId',
    asyncHandler((req, res) => {
      const bookId = String(req.params.bookId || '').trim();
      if (!getCatalog(req.db).bookById.has(bookId)) throw new AppError(404, 'BOOK_NOT_FOUND', '绘本不存在');
      stmt(req.db, 'INSERT OR IGNORE INTO favorites (user_id, book_id) VALUES (?, ?)').run(req.authUser!.id, bookId);
      res.status(201).json({ ok: true, bookId });
    })
  );

  router.delete(
    '/favorites/:bookId',
    asyncHandler((req, res) => {
      stmt(req.db, 'DELETE FROM favorites WHERE user_id = ? AND book_id = ?').run(req.authUser!.id, req.params.bookId);
      res.json({ ok: true });
    })
  );

  router.get(
    '/devices',
    asyncHandler((req, res) => {
      flushDeviceTouches(req.db);
      const uid = req.authUser!.id;
      const userRow = stmt(req.db, 'SELECT max_devices FROM users WHERE id = ?').get(uid) as { max_devices: number | null } | undefined;
      const rows = stmt(
        req.db,
        `SELECT device_id, device_name, device_type, ip_address, revoked_at, last_seen_at, created_at
         FROM devices WHERE user_id = ? AND revoked_at IS NULL
         ORDER BY last_seen_at DESC`
      ).all(uid) as any[];
      res.json({
        maxDevices: resolveEffectiveMaxDevices(userRow?.max_devices),
        devices: rows.map((d) => ({
          deviceId: d.device_id,
          deviceName: d.device_name,
          deviceType: d.device_type,
          ipAddress: d.ip_address,
          lastSeenAt: d.last_seen_at,
          createdAt: d.created_at,
          isCurrent: d.device_id === req.authUser!.deviceId,
        })),
      });
    })
  );

  router.delete(
    '/devices/:deviceId',
    asyncHandler((req, res) => {
      const deviceId = String(req.params.deviceId || '');
      const info = stmt(
        req.db,
        "UPDATE devices SET revoked_at = datetime('now'), session_nonce = '' WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL"
      ).run(req.authUser!.id, deviceId);
      if (info.changes === 0) throw new AppError(404, 'DEVICE_NOT_FOUND', '设备不存在或已下线');
      invalidateAuthDevice(req.db, req.authUser!.id, deviceId);
      res.json({ ok: true });
    })
  );

  return router;
}
