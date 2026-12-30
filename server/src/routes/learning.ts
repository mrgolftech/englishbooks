import { Router } from 'express';
import { getCatalog } from '../db/catalogCache';
import { stmt } from '../db/stmtCache';
import { requireAuth } from '../middleware/auth';
import { getCourseMediaCtx, resolveCourseMedia } from '../utils/courseMedia';
import { AppError, asyncHandler } from '../utils/errors';

type Rating = 'again' | 'hard' | 'good' | 'easy';

function computeSm2(
  cur: { ease_factor: number; interval_days: number; repetitions: number; lapses: number },
  rating: Rating
) {
  let { ease_factor: ease, interval_days: interval, repetitions: reps, lapses } = cur;
  if (rating === 'again') {
    reps = 0;
    interval = 1;
    lapses += 1;
    ease = Math.max(1.3, ease - 0.2);
  } else {
    const q = rating === 'hard' ? 3 : rating === 'good' ? 4 : 5;
    if (reps === 0) interval = rating === 'easy' ? 4 : 1;
    else if (reps === 1) interval = rating === 'hard' ? 3 : rating === 'good' ? 6 : 8;
    else {
      const mult = rating === 'hard' ? 1.2 : rating === 'easy' ? ease * 1.3 : ease;
      interval = Math.max(1, Math.round(interval * mult));
    }
    reps += 1;
    ease = Math.max(1.3, Number((ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2)));
  }
  return { ease, interval, reps, lapses };
}

export function createLearningRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/notebooks',
    asyncHandler((req, res) => {
      const rows = stmt(
        req.db,
        `SELECT n.id, n.name, n.is_default, n.created_at, COUNT(ni.id) AS item_count
         FROM notebooks n
         LEFT JOIN notebook_items ni ON ni.notebook_id = n.id
         WHERE n.user_id = ?
         GROUP BY n.id
         ORDER BY n.is_default DESC, n.id ASC`
      ).all(req.authUser!.id) as any[];
      res.json({
        notebooks: rows.map((r) => ({
          id: r.id,
          name: r.name,
          isDefault: r.is_default === 1,
          itemCount: r.item_count,
          createdAt: r.created_at,
        })),
      });
    })
  );

  router.post(
    '/notebooks',
    asyncHandler((req, res) => {
      const name = String(req.body?.name || '').trim().slice(0, 40);
      if (!name) throw new AppError(400, 'INVALID_INPUT', '生词本名称不能为空');
      const info = stmt(req.db, 'INSERT INTO notebooks (user_id, name, is_default) VALUES (?, ?, 0)').run(
        req.authUser!.id,
        name
      );
      res.status(201).json({ notebook: { id: Number(info.lastInsertRowid), name, isDefault: false, itemCount: 0 } });
    })
  );

  router.patch(
    '/notebooks/:id',
    asyncHandler((req, res) => {
      const name = String(req.body?.name || '').trim().slice(0, 40);
      if (!name) throw new AppError(400, 'INVALID_INPUT', '生词本名称不能为空');
      const info = stmt(req.db, 'UPDATE notebooks SET name = ? WHERE id = ? AND user_id = ?').run(
        name,
        Number(req.params.id),
        req.authUser!.id
      );
      if (info.changes === 0) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');
      res.json({ ok: true, name });
    })
  );

  router.delete(
    '/notebooks/:id',
    asyncHandler((req, res) => {
      const nb = stmt(req.db, 'SELECT id, is_default FROM notebooks WHERE id = ? AND user_id = ?').get(
        Number(req.params.id),
        req.authUser!.id
      ) as any;
      if (!nb) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');
      if (nb.is_default === 1) throw new AppError(400, 'CANNOT_DELETE_DEFAULT', '默认生词本不可删除');
      stmt(req.db, 'DELETE FROM notebooks WHERE id = ?').run(nb.id);
      res.json({ ok: true });
    })
  );

  router.get(
    '/notebooks/:id/items',
    asyncHandler((req, res) => {
      const nbId = Number(req.params.id);
      const nb = stmt(req.db, 'SELECT id, name, is_default FROM notebooks WHERE id = ? AND user_id = ?').get(
        nbId,
        req.authUser!.id
      ) as any;
      if (!nb) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');

      const catalog = getCatalog(req.db);
      const items = stmt(
        req.db,
        `SELECT ni.*, rs.repetitions, rs.interval_days, rs.next_review_at
         FROM notebook_items ni
         LEFT JOIN review_states rs ON rs.user_id = ? AND rs.word = ni.word
         WHERE ni.notebook_id = ?
         ORDER BY ni.created_at DESC`
      ).all(req.authUser!.id, nbId) as any[];

      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);
      const cwMap = new Map<string, { audio_local: string; audio_cdn: string }>();
      const clMap = new Map<string, { lesson_title: string; book_title: string }>();
      if (req.coursesDb && items.length > 0) {
        const missWords = Array.from(new Set(items.map((it) => String(it.word || '').toLowerCase()).filter((w) => w && !catalog.dictByWord.get(w)?.audioPath)));
        if (missWords.length > 0) {
          const ph = missWords.map(() => '?').join(',');
          for (const r of req.coursesDb.prepare(`SELECT word, audio_local, audio_cdn FROM course_words_dict WHERE word IN (${ph})`).all(...missWords) as any[]) {
            cwMap.set(r.word, r);
          }
        }
        const lessonIds = Array.from(new Set(items.map((it) => it.course_lesson_id).filter(Boolean)));
        if (lessonIds.length > 0) {
          const ph = lessonIds.map(() => '?').join(',');
          for (const r of req.coursesDb.prepare(`SELECT l.lesson_id, l.title AS lesson_title, b.title AS book_title FROM course_lessons l JOIN course_books b ON b.media_id = l.media_id WHERE l.lesson_id IN (${ph})`).all(...lessonIds) as any[]) {
            clMap.set(r.lesson_id, r);
          }
        }
      }

      res.json({
        notebook: { id: nb.id, name: nb.name, isDefault: nb.is_default === 1 },
        items: items.map((it) => {
          const wL = String(it.word || '').toLowerCase();
          const dictAudioPath = catalog.dictByWord.get(wL)?.audioPath || '';
          const cw = !dictAudioPath ? cwMap.get(wL) : undefined;
          const resolved = cw ? resolveCourseMedia(cw.audio_local, cw.audio_cdn, mode, localOk) : null;
          const cl = it.course_lesson_id ? clMap.get(it.course_lesson_id) : undefined;
          return {
            id: it.id,
            word: it.word,
            ipa: it.ipa,
            zh: it.zh,
            bookId: it.book_id,
            bookTitle: it.book_id ? catalog.bookById.get(it.book_id)?.title || '' : '',
            pageNo: it.page_no,
            courseMediaId: it.course_media_id || '',
            courseLessonId: it.course_lesson_id || '',
            courseBookTitle: cl?.book_title || '',
            courseLessonTitle: cl?.lesson_title || '',
            contextSentence: it.context_sentence,
            note: it.note,
            audioPath: dictAudioPath,
            audioUrl: resolved?.url || '',
            audioFallbackUrl: resolved?.fallbackUrl || '',
            createdAt: it.created_at,
            review: it.next_review_at
              ? { repetitions: it.repetitions, intervalDays: it.interval_days, nextReviewAt: it.next_review_at }
              : null,
          };
        }),
      });
    })
  );

  router.post(
    '/notebooks/:id/items',
    asyncHandler((req, res) => {
      const nbId = Number(req.params.id);
      const uid = req.authUser!.id;
      if (!stmt(req.db, 'SELECT id FROM notebooks WHERE id = ? AND user_id = ?').get(nbId, uid)) {
        throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');
      }

      const word = String(req.body?.word || '').trim().toLowerCase().slice(0, 64);
      if (!word) throw new AppError(400, 'INVALID_INPUT', '单词不能为空');
      const ipa = String(req.body?.ipa || '').trim().slice(0, 120);
      const zh = String(req.body?.zh || '').trim().slice(0, 300);
      const bookId = req.body?.bookId ? String(req.body.bookId).trim() : null;
      if (bookId && !getCatalog(req.db).bookById.has(bookId)) {
        throw new AppError(404, 'BOOK_NOT_FOUND', '关联的绘本不存在');
      }
      const pageNo = Number.isInteger(Number(req.body?.pageNo)) ? Number(req.body.pageNo) : null;
      const courseMediaId = String(req.body?.courseMediaId || '').trim().slice(0, 64);
      const courseLessonId = String(req.body?.courseLessonId || '').trim().slice(0, 64);
      const contextSentence = String(req.body?.contextSentence || '').trim().slice(0, 400);
      const note = String(req.body?.note || '').trim().slice(0, 400);

      let itemId = 0;
      req.db.transaction(() => {
        stmt(
          req.db,
          `INSERT INTO notebook_items (
             notebook_id, word, ipa, zh, book_id, page_no, course_media_id, course_lesson_id, context_sentence, note
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(notebook_id, word) DO UPDATE SET
             ipa = CASE WHEN excluded.ipa != '' THEN excluded.ipa ELSE notebook_items.ipa END,
             zh = CASE WHEN excluded.zh != '' THEN excluded.zh ELSE notebook_items.zh END,
             book_id = COALESCE(excluded.book_id, notebook_items.book_id),
             page_no = COALESCE(excluded.page_no, notebook_items.page_no),
             course_media_id = CASE WHEN excluded.course_media_id != '' THEN excluded.course_media_id ELSE notebook_items.course_media_id END,
             course_lesson_id = CASE WHEN excluded.course_lesson_id != '' THEN excluded.course_lesson_id ELSE notebook_items.course_lesson_id END,
             context_sentence = CASE WHEN excluded.context_sentence != '' THEN excluded.context_sentence ELSE notebook_items.context_sentence END,
             note = CASE WHEN excluded.note != '' THEN excluded.note ELSE notebook_items.note END`
        ).run(nbId, word, ipa, zh, bookId, pageNo, courseMediaId, courseLessonId, contextSentence, note);
        itemId = (
          stmt(req.db, 'SELECT id FROM notebook_items WHERE notebook_id = ? AND word = ?').get(nbId, word) as { id: number }
        ).id;
        stmt(req.db, 'INSERT OR IGNORE INTO review_states (user_id, word) VALUES (?, ?)').run(uid, word);
      })();

      res.status(201).json({ ok: true, id: itemId, word });
    })
  );

  router.delete(
    '/notebooks/:id/items/:itemId',
    asyncHandler((req, res) => {
      const nbId = Number(req.params.id);
      if (!stmt(req.db, 'SELECT id FROM notebooks WHERE id = ? AND user_id = ?').get(nbId, req.authUser!.id)) {
        throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');
      }
      stmt(req.db, 'DELETE FROM notebook_items WHERE id = ? AND notebook_id = ?').run(Number(req.params.itemId), nbId);
      res.json({ ok: true });
    })
  );

  router.get(
    '/review/due',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20) || 20));
      const catalog = getCatalog(req.db);
      const rows = stmt(
        req.db,
        `SELECT word, ease_factor, interval_days, repetitions, lapses, next_review_at
         FROM review_states
         WHERE user_id = ? AND next_review_at <= datetime('now')
         ORDER BY next_review_at ASC
         LIMIT ?`
      ).all(uid, limit) as any[];

      const savedMap = new Map<string, { zh: string; contextSentence: string; bookId: string | null }>();
      if (rows.length > 0) {
        const nbRows = stmt(
          req.db,
          `SELECT lower(ni.word) AS w, ni.zh, ni.context_sentence, ni.book_id
           FROM notebook_items ni
           JOIN notebooks n ON n.id = ni.notebook_id
           WHERE n.user_id = ?
           ORDER BY ni.id DESC`
        ).all(uid) as any[];
        for (const nr of nbRows) {
          if (!savedMap.has(nr.w)) {
            savedMap.set(nr.w, { zh: nr.zh || '', contextSentence: nr.context_sentence || '', bookId: nr.book_id || null });
          }
        }
      }

      const { mode, localOk } = getCourseMediaCtx(req.db, req.courseMediaDir);
      const cwMap = new Map<string, { phonetic: string; audio_local: string; audio_cdn: string }>();
      if (req.coursesDb && rows.length > 0) {
        const miss = Array.from(new Set(rows.map((r) => String(r.word || '').toLowerCase()).filter((w) => w && !catalog.dictByWord.get(w)?.audioPath)));
        if (miss.length > 0) {
          const ph = miss.map(() => '?').join(',');
          for (const cw of req.coursesDb.prepare(`SELECT word, phonetic, audio_local, audio_cdn FROM course_words_dict WHERE word IN (${ph})`).all(...miss) as any[]) {
            cwMap.set(cw.word, cw);
          }
        }
      }

      res.json({
        due: rows.map((r) => {
          const wL = String(r.word || '').toLowerCase();
          const d = catalog.dictByWord.get(wL);
          const saved = savedMap.get(wL);
          const cw = !d?.audioPath ? cwMap.get(wL) : undefined;
          const audioUrl = cw ? resolveCourseMedia(cw.audio_local, cw.audio_cdn, mode, localOk).url : '';
          const courseIpa = cw?.phonetic ? [String(cw.phonetic).replace(/^\[|\]$/g, '')] : [];
          return {
            word: r.word,
            ipa: d?.ipa?.length ? d.ipa : courseIpa,
            zh: saved?.zh ? [saved.zh] : d?.zh || [],
            audioPath: d?.audioPath || '',
            audioUrl,
            contextSentence: saved?.contextSentence || '',
            bookId: saved?.bookId || null,
            easeFactor: r.ease_factor,
            intervalDays: r.interval_days,
            repetitions: r.repetitions,
            lapses: r.lapses,
            nextReviewAt: r.next_review_at,
          };
        }),
      });
    })
  );

  router.post(
    '/review/submit',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      const word = String(req.body?.word || '').trim().toLowerCase();
      const rating = String(req.body?.rating || '').trim() as Rating;
      if (!word || !['again', 'hard', 'good', 'easy'].includes(rating)) {
        throw new AppError(400, 'INVALID_INPUT', '请提供有效单词和评分（again/hard/good/easy）');
      }

      stmt(req.db, 'INSERT OR IGNORE INTO review_states (user_id, word) VALUES (?, ?)').run(uid, word);
      const cur = stmt(
        req.db,
        'SELECT ease_factor, interval_days, repetitions, lapses FROM review_states WHERE user_id = ? AND word = ?'
      ).get(uid, word) as any;

      const next = computeSm2(cur, rating);
      const offsetExpr = rating === 'again' ? '+10 minutes' : `+${next.interval} days`;

      req.db.transaction(() => {
        stmt(
          req.db,
          `UPDATE review_states
           SET ease_factor = ?, interval_days = ?, repetitions = ?, lapses = ?,
               next_review_at = datetime('now', ?), last_reviewed_at = datetime('now')
           WHERE user_id = ? AND word = ?`
        ).run(next.ease, next.interval, next.reps, next.lapses, offsetExpr, uid, word);
        stmt(req.db, 'INSERT INTO review_logs (user_id, word, rating) VALUES (?, ?, ?)').run(uid, word, rating);
      })();

      const updated = stmt(req.db, 'SELECT * FROM review_states WHERE user_id = ? AND word = ?').get(uid, word) as any;
      res.json({
        state: {
          word: updated.word,
          easeFactor: updated.ease_factor,
          intervalDays: updated.interval_days,
          repetitions: updated.repetitions,
          lapses: updated.lapses,
          nextReviewAt: updated.next_review_at,
          lastReviewedAt: updated.last_reviewed_at,
        },
      });
    })
  );

  return router;
}
