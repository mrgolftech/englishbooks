import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { resolveEffectiveMaxDevices } from '../utils/devices';
import { AppError, asyncHandler } from '../utils/errors';

const VALID_THEMES = new Set(['light', 'dark', 'system']);
const VALID_LAYOUTS = new Set(['auto', 'single', 'spread']);
const VALID_CAPTIONS = new Set(['bilingual', 'en', 'off']);
const VALID_TRACKS = new Set(['dub', 'anim']);
const VALID_COVERS = new Set(['flat', 'printed']);

export function createUserRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/preferences',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      req.db.prepare('INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)').run(uid);
      const pref = req.db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(uid) as any;
      res.json({
        preferences: {
          theme: pref.theme,
          layoutMode: pref.layout_mode,
          captionMode: pref.caption_mode,
          defaultTrack: pref.default_track,
          playbackRate: pref.playback_rate,
          autoTurnPage: pref.auto_turn_page === 1,
          coverStyle: pref.cover_style,
        },
      });
    })
  );

  router.put(
    '/preferences',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      req.db.prepare('INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)').run(uid);
      const cur = req.db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(uid) as any;
      const b = req.body || {};

      const theme = VALID_THEMES.has(b.theme) ? b.theme : cur.theme;
      const layoutMode = VALID_LAYOUTS.has(b.layoutMode) ? b.layoutMode : cur.layout_mode;
      const captionMode = VALID_CAPTIONS.has(b.captionMode) ? b.captionMode : cur.caption_mode;
      const defaultTrack = VALID_TRACKS.has(b.defaultTrack) ? b.defaultTrack : cur.default_track;
      const coverStyle = VALID_COVERS.has(b.coverStyle) ? b.coverStyle : cur.cover_style;
      const rateNum = Number(b.playbackRate);
      const playbackRate =
        Number.isFinite(rateNum) && rateNum >= 0.5 && rateNum <= 2.0 ? rateNum : cur.playback_rate;
      const autoTurnPage =
        typeof b.autoTurnPage === 'boolean' ? (b.autoTurnPage ? 1 : 0) : cur.auto_turn_page;

      req.db
        .prepare(
          `UPDATE user_preferences
           SET theme = ?, layout_mode = ?, caption_mode = ?, default_track = ?,
               playback_rate = ?, auto_turn_page = ?, cover_style = ?, updated_at = datetime('now')
           WHERE user_id = ?`
        )
        .run(theme, layoutMode, captionMode, defaultTrack, playbackRate, autoTurnPage, coverStyle, uid);

      res.json({
        preferences: {
          theme,
          layoutMode,
          captionMode,
          defaultTrack,
          playbackRate,
          autoTurnPage: autoTurnPage === 1,
          coverStyle,
        },
      });
    })
  );

  router.get(
    '/progress/:bookId',
    asyncHandler((req, res) => {
      const row = req.db
        .prepare('SELECT * FROM reading_progress WHERE user_id = ? AND book_id = ?')
        .get(req.authUser!.id, req.params.bookId) as any;
      res.json({
        progress: row
          ? {
              bookId: row.book_id,
              lastPage: row.last_page,
              lastTrack: row.last_track,
              lastPositionSec: row.last_position_sec,
              completed: row.completed === 1,
              readCount: row.read_count,
              totalDurationSec: row.total_duration_sec,
              lastReadAt: row.last_read_at,
            }
          : null,
      });
    })
  );

  router.put(
    '/progress/:bookId',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      const bookId = String(req.params.bookId || '').trim();
      const exists = req.db.prepare('SELECT 1 FROM books WHERE id = ?').get(bookId);
      if (!exists) throw new AppError(404, 'BOOK_NOT_FOUND', '绘本不存在');

      const b = req.body || {};
      const lastPage = Math.max(0, Math.floor(Number(b.lastPage || 0) || 0));
      const lastTrack = b.lastTrack === 'anim' ? 'anim' : 'dub';
      const lastPositionSec = Math.max(0, Number(b.lastPositionSec || 0) || 0);
      const completed = b.completed ? 1 : 0;
      const addDurationSec = Math.min(3600, Math.max(0, Math.floor(Number(b.addDurationSec || 0) || 0)));

      req.db
        .prepare(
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
        )
        .run(uid, bookId, lastPage, lastTrack, lastPositionSec, completed, addDurationSec);

      const updated = req.db
        .prepare('SELECT * FROM reading_progress WHERE user_id = ? AND book_id = ?')
        .get(uid, bookId) as any;

      res.json({
        progress: {
          bookId: updated.book_id,
          lastPage: updated.last_page,
          lastTrack: updated.last_track,
          lastPositionSec: updated.last_position_sec,
          completed: updated.completed === 1,
          readCount: updated.read_count,
          totalDurationSec: updated.total_duration_sec,
          lastReadAt: updated.last_read_at,
        },
      });
    })
  );

  router.get(
    '/recent',
    asyncHandler((req, res) => {
      const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10) || 10));
      const rows = req.db
        .prepare(
          `SELECT rp.*, b.title, b.series_slug, s.title AS series_title, b.number, b.cover_path, b.page_count
           FROM reading_progress rp
           JOIN books b ON b.id = rp.book_id
           JOIN series s ON s.slug = b.series_slug
           WHERE rp.user_id = ?
           ORDER BY rp.last_read_at DESC
           LIMIT ?`
        )
        .all(req.authUser!.id, limit) as any[];

      res.json({
        items: rows.map((r) => ({
          bookId: r.book_id,
          title: r.title,
          seriesSlug: r.series_slug,
          seriesTitle: r.series_title,
          number: r.number,
          coverPath: r.cover_path,
          pageCount: r.page_count,
          lastPage: r.last_page,
          lastTrack: r.last_track,
          completed: r.completed === 1,
          lastReadAt: r.last_read_at,
        })),
      });
    })
  );

  router.get(
    '/stats',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      const prog = req.db
        .prepare(
          `SELECT COUNT(*) AS started_books,
                  COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) AS completed_books,
                  COALESCE(SUM(total_duration_sec), 0) AS total_duration_sec
           FROM reading_progress WHERE user_id = ?`
        )
        .get(uid) as any;
      const favCount = (req.db.prepare('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?').get(uid) as any).c;
      const vocabCount = (
        req.db
          .prepare(
            `SELECT COUNT(DISTINCT lower(ni.word)) AS c
             FROM notebook_items ni JOIN notebooks n ON n.id = ni.notebook_id
             WHERE n.user_id = ?`
          )
          .get(uid) as any
      ).c;
      const dueCount = (
        req.db
          .prepare("SELECT COUNT(*) AS c FROM review_states WHERE user_id = ? AND next_review_at <= datetime('now')")
          .get(uid) as any
      ).c;
      const totalReviews = (req.db.prepare('SELECT COUNT(*) AS c FROM review_logs WHERE user_id = ?').get(uid) as any).c;
      const activeDays = req.db
        .prepare(
          `SELECT DISTINCT date(dt) AS d FROM (
             SELECT last_read_at AS dt FROM reading_progress WHERE user_id = ?
             UNION ALL
             SELECT reviewed_at AS dt FROM review_logs WHERE user_id = ?
           ) ORDER BY d DESC LIMIT 365`
        )
        .all(uid, uid) as Array<{ d: string }>;

      res.json({
        stats: {
          startedBooks: prog.started_books,
          completedBooks: prog.completed_books,
          totalDurationSec: prog.total_duration_sec,
          favoriteBooks: favCount,
          vocabCount,
          dueReviewCount: dueCount,
          totalReviews,
          activeDaysCount: activeDays.length,
        },
      });
    })
  );

  router.get(
    '/favorites',
    asyncHandler((req, res) => {
      const rows = req.db
        .prepare(
          `SELECT b.id, b.series_slug, s.title AS series_title, b.number, b.title, b.mission,
                  b.cover_path, b.page_count, f.created_at, rp.last_page, rp.completed
           FROM favorites f
           JOIN books b ON b.id = f.book_id
           JOIN series s ON s.slug = b.series_slug
           LEFT JOIN reading_progress rp ON rp.book_id = b.id AND rp.user_id = f.user_id
           WHERE f.user_id = ?
           ORDER BY f.created_at DESC`
        )
        .all(req.authUser!.id) as any[];
      res.json({
        items: rows.map((r) => ({
          id: r.id,
          seriesSlug: r.series_slug,
          seriesTitle: r.series_title,
          number: r.number,
          title: r.title,
          mission: r.mission,
          coverPath: r.cover_path,
          pageCount: r.page_count,
          favoritedAt: r.created_at,
          lastPage: r.last_page ?? 0,
          completed: r.completed === 1,
        })),
      });
    })
  );

  router.post(
    '/favorites/:bookId',
    asyncHandler((req, res) => {
      const bookId = String(req.params.bookId || '').trim();
      if (!req.db.prepare('SELECT 1 FROM books WHERE id = ?').get(bookId)) {
        throw new AppError(404, 'BOOK_NOT_FOUND', '绘本不存在');
      }
      req.db
        .prepare('INSERT OR IGNORE INTO favorites (user_id, book_id) VALUES (?, ?)')
        .run(req.authUser!.id, bookId);
      res.status(201).json({ ok: true, bookId });
    })
  );

  router.delete(
    '/favorites/:bookId',
    asyncHandler((req, res) => {
      req.db
        .prepare('DELETE FROM favorites WHERE user_id = ? AND book_id = ?')
        .run(req.authUser!.id, req.params.bookId);
      res.json({ ok: true });
    })
  );

  router.get(
    '/devices',
    asyncHandler((req, res) => {
      const userRow = req.db
        .prepare('SELECT max_devices FROM users WHERE id = ?')
        .get(req.authUser!.id) as { max_devices: number | null } | undefined;
      const rows = req.db
        .prepare(
          `SELECT device_id, device_name, device_type, ip_address, revoked_at, last_seen_at, created_at
           FROM devices WHERE user_id = ? AND revoked_at IS NULL
           ORDER BY last_seen_at DESC`
        )
        .all(req.authUser!.id) as any[];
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
      const info = req.db
        .prepare("UPDATE devices SET revoked_at = datetime('now'), session_nonce = '' WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL")
        .run(req.authUser!.id, req.params.deviceId);
      if (info.changes === 0) throw new AppError(404, 'DEVICE_NOT_FOUND', '设备不存在或已下线');
      res.json({ ok: true });
    })
  );

  return router;
}
