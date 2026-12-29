import { Router } from 'express';
import { getCatalog, type CachedBook } from '../db/catalogCache';
import { stmt } from '../db/stmtCache';
import { requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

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

function findBookLineMatch(book: CachedBook, q: string, qL: string): { pageNo: number; text: string; matchCount: number } | null {
  if (!book.allTextL.includes(qL)) return null;
  let first: { pageNo: number; text: string; matchCount: number } | null = null;
  for (const p of book.pages) {
    if (p.textEnL.includes(qL) || p.textZhL.includes(qL)) {
      if (!first) first = { pageNo: p.pageNo, text: buildSnippet(p.textEn, p.textZh, q), matchCount: 1 };
      else first.matchCount += 1;
    }
  }
  return first;
}

export function createBooksRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/series',
    requireAuth,
    asyncHandler((req, res) => {
      const catalog = getCatalog(req.db);
      const rows = stmt(req.db, 'SELECT book_id, completed FROM reading_progress WHERE user_id = ?').all(
        req.authUser!.id
      ) as Array<{ book_id: string; completed: number }>;

      const readMap = new Map<string, number>();
      const doneMap = new Map<string, number>();
      for (const r of rows) {
        const b = catalog.bookById.get(r.book_id);
        if (!b) continue;
        readMap.set(b.seriesSlug, (readMap.get(b.seriesSlug) || 0) + 1);
        if (r.completed === 1) doneMap.set(b.seriesSlug, (doneMap.get(b.seriesSlug) || 0) + 1);
      }

      res.json({
        series: catalog.series.map((s) => ({
          ...s,
          readCount: readMap.get(s.slug) || 0,
          completedCount: doneMap.get(s.slug) || 0,
        })),
      });
    })
  );

  router.get(
    '/books',
    requireAuth,
    asyncHandler((req, res) => {
      const catalog = getCatalog(req.db);
      const userId = req.authUser!.id;
      const series = typeof req.query.series === 'string' ? req.query.series.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const rawScope = typeof req.query.scope === 'string' ? req.query.scope.trim().toLowerCase() : 'all';
      const scope = VALID_SCOPES.has(rawScope) ? rawScope : 'all';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      const page = Math.max(1, Number(req.query.page || 1) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 24) || 24));

      const progRows = stmt(
        req.db,
        'SELECT book_id, last_page, last_track, completed, last_read_at FROM reading_progress WHERE user_id = ?'
      ).all(userId) as Array<{ book_id: string; last_page: number; last_track: string; completed: number; last_read_at: string }>;
      const progMap = new Map(progRows.map((r) => [r.book_id, r]));

      const favRows = stmt(req.db, 'SELECT book_id FROM favorites WHERE user_id = ?').all(userId) as Array<{ book_id: string }>;
      const favSet = new Set(favRows.map((r) => r.book_id));

      const qL = q.toLowerCase();
      const numRaw = q.replace(/^#+/, '').trim();
      const isDigits = /^\d+$/.test(numRaw);
      const numInt = isDigits ? Number(numRaw) : -1;

      const primary: Array<{ book: CachedBook; matchedLine: { pageNo: number; text: string; matchCount: number } | null | undefined }> = [];
      const secondary: typeof primary = [];

      for (const b of catalog.books) {
        if (series && series !== 'all' && b.seriesSlug !== series) continue;
        const prog = progMap.get(b.id);
        const isFav = favSet.has(b.id);
        if (status === 'unread' && prog) continue;
        if (status === 'reading' && (!prog || prog.completed === 1)) continue;
        if (status === 'completed' && (!prog || prog.completed !== 1)) continue;
        if (status === 'favorite' && !isFav) continue;

        if (!q) {
          primary.push({ book: b, matchedLine: null });
          continue;
        }

        if (scope === 'title') {
          if (b.titleL.includes(qL) || b.missionL.includes(qL)) primary.push({ book: b, matchedLine: null });
        } else if (scope === 'number') {
          const hit = isDigits ? b.numberInt === numInt : b.numberL.includes(qL) || b.idL.includes(qL);
          if (hit) primary.push({ book: b, matchedLine: null });
        } else if (scope === 'text') {
          const line = findBookLineMatch(b, q, qL);
          if (line) primary.push({ book: b, matchedLine: line });
        } else {
          const numHit = isDigits ? b.numberInt === numInt : b.numberL.includes(qL);
          const priorityHit = b.titleL.includes(qL) || b.missionL.includes(qL) || numHit;
          const metaHit = priorityHit || b.idL.includes(qL);
          if (priorityHit) {
            primary.push({ book: b, matchedLine: undefined });
          } else if (metaHit) {
            secondary.push({ book: b, matchedLine: undefined });
          } else {
            const line = findBookLineMatch(b, q, qL);
            if (line) secondary.push({ book: b, matchedLine: line });
          }
        }
      }

      const matched = secondary.length ? primary.concat(secondary) : primary;
      const total = matched.length;
      const offset = (page - 1) * limit;
      const slice = matched.slice(offset, offset + limit);

      res.json({
        scope,
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        items: slice.map(({ book: b, matchedLine }) => {
          const prog = progMap.get(b.id);
          const resolvedLine = matchedLine === undefined ? findBookLineMatch(b, q, qL) : matchedLine;
          return {
            id: b.id,
            seriesSlug: b.seriesSlug,
            seriesTitle: b.seriesTitle,
            number: b.number,
            title: b.title,
            mission: b.mission,
            coverPath: b.coverPath,
            printedCoverPath: b.printedCoverPath,
            coverLayout: b.coverLayout,
            pageCount: b.pageCount,
            hasDubTiming: b.hasDubTiming,
            hasAnimTiming: b.hasAnimTiming,
            hasLearning: b.hasLearning,
            isFavorite: favSet.has(b.id),
            matchedLine: resolvedLine,
            progress: prog
              ? {
                  lastPage: prog.last_page,
                  lastTrack: prog.last_track,
                  completed: prog.completed === 1,
                  lastReadAt: prog.last_read_at,
                }
              : null,
          };
        }),
      });
    })
  );

  router.get(
    '/books/:id',
    requireAuth,
    asyncHandler((req, res) => {
      const userId = req.authUser!.id;
      const bookId = String(req.params.id || '').trim();
      const b = getCatalog(req.db).bookById.get(bookId);
      if (!b) throw new AppError(404, 'BOOK_NOT_FOUND', '绘本不存在');

      const progress = stmt(req.db, 'SELECT * FROM reading_progress WHERE user_id = ? AND book_id = ?').get(
        userId,
        bookId
      ) as any;
      const fav = stmt(req.db, 'SELECT 1 FROM favorites WHERE user_id = ? AND book_id = ?').get(userId, bookId);
      const linkedRow = req.coursesDb
        ? (req.coursesDb
            .prepare(
              `SELECT lesson_id, media_id, title, has_video, has_exam, exam_question_count
               FROM course_lessons WHERE linked_book_id = ? LIMIT 1`
            )
            .get(bookId) as Record<string, any> | undefined)
        : undefined;

      res.json({
        book: {
          id: b.id,
          seriesSlug: b.seriesSlug,
          seriesTitle: b.seriesTitle,
          number: b.number,
          title: b.title,
          mission: b.mission,
          coverPath: b.coverPath,
          printedCoverPath: b.printedCoverPath,
          frontPath: b.frontPath,
          backPath: b.backPath,
          coverLayout: b.coverLayout,
          dubAudioPath: b.dubAudioPath,
          dubAudioSource: b.dubAudioSource,
          animAudioPath: b.animAudioPath,
          animSrtPath: b.animSrtPath,
          pageCount: b.pageCount,
          hasDubTiming: b.hasDubTiming,
          hasAnimTiming: b.hasAnimTiming,
          hasLearning: b.hasLearning,
          isFavorite: Boolean(fav),
          prevBook: b.prevBook,
          nextBook: b.nextBook,
          linkedCourse: linkedRow
            ? {
                mediaId: linkedRow.media_id,
                lessonId: linkedRow.lesson_id,
                title: linkedRow.title,
                hasVideo: Boolean(linkedRow.has_video),
                hasExam: Boolean(linkedRow.has_exam),
                examQuestionCount: linkedRow.exam_question_count || 0,
              }
            : null,
        },
        pages: b.pages.map((p) => p.publicJson),
        animCaptions: b.animCaptions,
        contextPatches: b.contextPatches,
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
