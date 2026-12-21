import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';
import { escapeLike } from '../utils/sql';

const VALID_SCOPES = new Set(['all', 'title', 'number', 'text']);

function buildSnippet(textEn: string, textZh: string, q: string): string {
  const cleanEn = String(textEn || '').replace(/\s+/g, ' ').trim();
  const cleanZh = String(textZh || '').replace(/\s+/g, ' ').trim();
  const needle = q.toLowerCase();
  const raw = cleanEn.toLowerCase().includes(needle) ? cleanEn : cleanZh || cleanEn;
  if (raw.length <= 84) return raw;
  const idx = raw.toLowerCase().indexOf(needle);
  if (idx < 0) return `${raw.slice(0, 80)}…`;
  const start = Math.max(0, idx - 26);
  const end = Math.min(raw.length, idx + q.length + 46);
  return `${start > 0 ? '…' : ''}${raw.slice(start, end)}${end < raw.length ? '…' : ''}`;
}

export function createBooksRouter(): Router {
  const router = Router();

  router.get(
    '/series',
    requireAuth,
    asyncHandler((req, res) => {
      const userId = req.authUser!.id;
      const rows = req.db
        .prepare(
          `SELECT s.slug, s.title, s.description, s.level_tag, s.sort_order, s.book_count, s.cover_path,
                  COUNT(rp.book_id) AS read_count,
                  COALESCE(SUM(CASE WHEN rp.completed = 1 THEN 1 ELSE 0 END), 0) AS completed_count
           FROM series s
           LEFT JOIN books b ON b.series_slug = s.slug
           LEFT JOIN reading_progress rp ON rp.book_id = b.id AND rp.user_id = ?
           GROUP BY s.slug
           ORDER BY s.sort_order ASC`
        )
        .all(userId) as any[];

      res.json({
        series: rows.map((r) => ({
          slug: r.slug,
          title: r.title,
          description: r.description,
          levelTag: r.level_tag,
          sortOrder: r.sort_order,
          bookCount: r.book_count,
          coverPath: r.cover_path,
          readCount: r.read_count,
          completedCount: r.completed_count,
        })),
      });
    })
  );

  router.get(
    '/books',
    requireAuth,
    asyncHandler((req, res) => {
      const userId = req.authUser!.id;
      const series = typeof req.query.series === 'string' ? req.query.series.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const rawScope = typeof req.query.scope === 'string' ? req.query.scope.trim().toLowerCase() : 'all';
      const scope = VALID_SCOPES.has(rawScope) ? rawScope : 'all';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      const page = Math.max(1, Number(req.query.page || 1) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 24) || 24));
      const offset = (page - 1) * limit;

      const where: string[] = [];
      const params: unknown[] = [userId, userId];
      const orderParams: unknown[] = [];
      let orderPrefix = '';
      const like = q ? `%${escapeLike(q)}%` : '';

      if (series && series !== 'all') {
        where.push('b.series_slug = ?');
        params.push(series);
      }
      if (q) {
        const numRaw = q.replace(/^#+/, '').trim();
        const isDigits = /^\d+$/.test(numRaw);
        const numInt = isDigits ? Number(numRaw) : -1;

        if (scope === 'title') {
          where.push("(b.title LIKE ? ESCAPE '\\' OR b.mission LIKE ? ESCAPE '\\')");
          params.push(like, like);
        } else if (scope === 'number') {
          if (isDigits) {
            where.push('CAST(b.number AS INTEGER) = ?');
            params.push(numInt);
          } else {
            where.push("(b.number LIKE ? ESCAPE '\\' OR b.id LIKE ? ESCAPE '\\')");
            params.push(like, like);
          }
        } else if (scope === 'text') {
          where.push(
            "EXISTS (SELECT 1 FROM book_pages bp WHERE bp.book_id = b.id AND (bp.text_en LIKE ? ESCAPE '\\' OR bp.text_zh LIKE ? ESCAPE '\\'))"
          );
          params.push(like, like);
        } else if (isDigits) {
          where.push(
            "(b.title LIKE ? ESCAPE '\\' OR b.mission LIKE ? ESCAPE '\\' OR CAST(b.number AS INTEGER) = ? OR b.id LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM book_pages bp WHERE bp.book_id = b.id AND (bp.text_en LIKE ? ESCAPE '\\' OR bp.text_zh LIKE ? ESCAPE '\\')))"
          );
          params.push(like, like, numInt, like, like, like);
          orderPrefix =
            "CASE WHEN (b.title LIKE ? ESCAPE '\\' OR b.mission LIKE ? ESCAPE '\\' OR CAST(b.number AS INTEGER) = ?) THEN 0 ELSE 1 END ASC, ";
          orderParams.push(like, like, numInt);
        } else {
          where.push(
            "(b.title LIKE ? ESCAPE '\\' OR b.mission LIKE ? ESCAPE '\\' OR b.number LIKE ? ESCAPE '\\' OR b.id LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM book_pages bp WHERE bp.book_id = b.id AND (bp.text_en LIKE ? ESCAPE '\\' OR bp.text_zh LIKE ? ESCAPE '\\')))"
          );
          params.push(like, like, like, like, like, like);
          orderPrefix =
            "CASE WHEN (b.title LIKE ? ESCAPE '\\' OR b.mission LIKE ? ESCAPE '\\' OR b.number LIKE ? ESCAPE '\\') THEN 0 ELSE 1 END ASC, ";
          orderParams.push(like, like, like);
        }
      }
      if (status === 'unread') where.push('rp.book_id IS NULL');
      else if (status === 'reading') where.push('rp.book_id IS NOT NULL AND rp.completed = 0');
      else if (status === 'completed') where.push('rp.completed = 1');
      else if (status === 'favorite') where.push('f.book_id IS NOT NULL');

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const baseFrom = `
        FROM books b
        JOIN series s ON s.slug = b.series_slug
        LEFT JOIN reading_progress rp ON rp.book_id = b.id AND rp.user_id = ?
        LEFT JOIN favorites f ON f.book_id = b.id AND f.user_id = ?
        ${whereSql}
      `;

      const total = (req.db.prepare(`SELECT COUNT(*) AS c ${baseFrom}`).get(...params) as any).c;
      const items = req.db
        .prepare(
          `SELECT b.id, b.series_slug, s.title AS series_title, b.number, b.sort_order,
                  b.title, b.mission, b.cover_path, b.printed_cover_path, b.cover_layout,
                  b.page_count, b.has_dub_timing, b.has_anim_timing, b.has_learning,
                  rp.last_page, rp.last_track, rp.completed, rp.last_read_at,
                  CASE WHEN f.book_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite
           ${baseFrom}
           ORDER BY ${orderPrefix}s.sort_order ASC, b.sort_order ASC
           LIMIT ? OFFSET ?`
        )
        .all(...params, ...orderParams, limit, offset) as any[];

      const matchMap = new Map<string, { pageNo: number; text: string; matchCount: number }>();
      if (q && (scope === 'all' || scope === 'text') && items.length > 0) {
        const ids = items.map((b) => b.id);
        const placeholders = ids.map(() => '?').join(',');
        const hits = req.db
          .prepare(
            `SELECT book_id, page_no, text_en, text_zh
             FROM book_pages
             WHERE book_id IN (${placeholders})
               AND (text_en LIKE ? ESCAPE '\\' OR text_zh LIKE ? ESCAPE '\\')
             ORDER BY book_id ASC, page_no ASC`
          )
          .all(...ids, like, like) as Array<{
            book_id: string;
            page_no: number;
            text_en: string;
            text_zh: string;
          }>;
        for (const h of hits) {
          const existing = matchMap.get(h.book_id);
          if (!existing) {
            matchMap.set(h.book_id, {
              pageNo: h.page_no,
              text: buildSnippet(h.text_en, h.text_zh, q),
              matchCount: 1,
            });
          } else {
            existing.matchCount += 1;
          }
        }
      }

      res.json({
        scope,
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        items: items.map((b) => ({
          id: b.id,
          seriesSlug: b.series_slug,
          seriesTitle: b.series_title,
          number: b.number,
          title: b.title,
          mission: b.mission,
          coverPath: b.cover_path,
          printedCoverPath: b.printed_cover_path,
          coverLayout: b.cover_layout,
          pageCount: b.page_count,
          hasDubTiming: b.has_dub_timing === 1,
          hasAnimTiming: b.has_anim_timing === 1,
          hasLearning: b.has_learning === 1,
          isFavorite: b.is_favorite === 1,
          matchedLine: matchMap.get(b.id) || null,
          progress:
            b.last_read_at !== null
              ? {
                  lastPage: b.last_page,
                  lastTrack: b.last_track,
                  completed: b.completed === 1,
                  lastReadAt: b.last_read_at,
                }
              : null,
        })),
      });
    })
  );

  router.get(
    '/books/:id',
    requireAuth,
    asyncHandler((req, res) => {
      const userId = req.authUser!.id;
      const bookId = String(req.params.id || '').trim();
      const b = req.db
        .prepare(
          `SELECT b.*, s.title AS series_title
           FROM books b JOIN series s ON s.slug = b.series_slug
           WHERE b.id = ?`
        )
        .get(bookId) as any;

      if (!b) {
        throw new AppError(404, 'BOOK_NOT_FOUND', '绘本不存在');
      }

      const pages = req.db
        .prepare('SELECT * FROM book_pages WHERE book_id = ? ORDER BY page_no ASC')
        .all(bookId) as any[];
      const captions = req.db
        .prepare('SELECT seq, start_sec, end_sec, text FROM book_anim_captions WHERE book_id = ? ORDER BY seq ASC')
        .all(bookId) as any[];
      const patches = req.db
        .prepare('SELECT page_no, word, phrase, zh FROM dict_context_patches WHERE book_id = ?')
        .all(bookId) as any[];
      const progress = req.db
        .prepare('SELECT * FROM reading_progress WHERE user_id = ? AND book_id = ?')
        .get(userId, bookId) as any;
      const fav = req.db
        .prepare('SELECT 1 FROM favorites WHERE user_id = ? AND book_id = ?')
        .get(userId, bookId);
      const prevBook = req.db
        .prepare('SELECT id, title FROM books WHERE series_slug = ? AND sort_order < ? ORDER BY sort_order DESC LIMIT 1')
        .get(b.series_slug, b.sort_order) as { id: string; title: string } | undefined;
      const nextBook = req.db
        .prepare('SELECT id, title FROM books WHERE series_slug = ? AND sort_order > ? ORDER BY sort_order ASC LIMIT 1')
        .get(b.series_slug, b.sort_order) as { id: string; title: string } | undefined;

      const patchMap: Record<string, Record<string, { phrase: string; zh: string }>> = {};
      for (const p of patches) {
        const pk = String(p.page_no);
        if (!patchMap[pk]) patchMap[pk] = {};
        patchMap[pk][p.word] = { phrase: p.phrase, zh: p.zh };
      }

      res.json({
        book: {
          id: b.id,
          seriesSlug: b.series_slug,
          seriesTitle: b.series_title,
          number: b.number,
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
          isFavorite: Boolean(fav),
          prevBook: prevBook || null,
          nextBook: nextBook || null,
        },
        pages: pages.map((p) => ({
          pageNo: p.page_no,
          imagePath: p.image_path,
          textEn: p.text_en,
          textZh: p.text_zh,
          dubStart: p.dub_start,
          dubEnd: p.dub_end,
          animStart: p.anim_start,
          animEnd: p.anim_end,
          isSilent: p.is_silent === 1,
          vocab: JSON.parse(p.vocab_json || '[]'),
          sentence: JSON.parse(p.sentence_json || 'null'),
        })),
        animCaptions: captions.map((c) => [c.start_sec, c.end_sec, c.text]),
        contextPatches: patchMap,
        progress: progress
          ? {
              lastPage: progress.last_page,
              lastTrack: progress.last_track,
              lastPositionSec: progress.last_position_sec,
              completed: progress.completed === 1,
              readCount: progress.read_count,
              totalDurationSec: progress.total_duration_sec,
              lastReadAt: progress.last_read_at,
            }
          : null,
      });
    })
  );

  return router;
}
