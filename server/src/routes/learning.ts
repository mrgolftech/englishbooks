import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

type Rating = 'again' | 'hard' | 'good' | 'easy';

function computeSm2(
  cur: { ease_factor: number; interval_days: number; repetitions: number; lapses: number },
  rating: Rating
) {
  let ease = cur.ease_factor;
  let interval = cur.interval_days;
  let reps = cur.repetitions;
  let lapses = cur.lapses;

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
      const uid = req.authUser!.id;
      const rows = req.db
        .prepare(
          `SELECT n.id, n.name, n.is_default, n.created_at, COUNT(ni.id) AS item_count
           FROM notebooks n
           LEFT JOIN notebook_items ni ON ni.notebook_id = n.id
           WHERE n.user_id = ?
           GROUP BY n.id
           ORDER BY n.is_default DESC, n.id ASC`
        )
        .all(uid) as any[];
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
      const info = req.db
        .prepare('INSERT INTO notebooks (user_id, name, is_default) VALUES (?, ?, 0)')
        .run(req.authUser!.id, name);
      res.status(201).json({
        notebook: { id: Number(info.lastInsertRowid), name, isDefault: false, itemCount: 0 },
      });
    })
  );

  router.patch(
    '/notebooks/:id',
    asyncHandler((req, res) => {
      const name = String(req.body?.name || '').trim().slice(0, 40);
      if (!name) throw new AppError(400, 'INVALID_INPUT', '生词本名称不能为空');
      const info = req.db
        .prepare('UPDATE notebooks SET name = ? WHERE id = ? AND user_id = ?')
        .run(name, Number(req.params.id), req.authUser!.id);
      if (info.changes === 0) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');
      res.json({ ok: true, name });
    })
  );

  router.delete(
    '/notebooks/:id',
    asyncHandler((req, res) => {
      const nb = req.db
        .prepare('SELECT id, is_default FROM notebooks WHERE id = ? AND user_id = ?')
        .get(Number(req.params.id), req.authUser!.id) as any;
      if (!nb) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');
      if (nb.is_default === 1) throw new AppError(400, 'CANNOT_DELETE_DEFAULT', '默认生词本不可删除');
      req.db.prepare('DELETE FROM notebooks WHERE id = ?').run(nb.id);
      res.json({ ok: true });
    })
  );

  router.get(
    '/notebooks/:id/items',
    asyncHandler((req, res) => {
      const nbId = Number(req.params.id);
      const nb = req.db
        .prepare('SELECT id, name, is_default FROM notebooks WHERE id = ? AND user_id = ?')
        .get(nbId, req.authUser!.id) as any;
      if (!nb) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');

      const items = req.db
        .prepare(
          `SELECT ni.*, b.title AS book_title, d.audio_path, d.audio_kind,
                  rs.repetitions, rs.interval_days, rs.next_review_at
           FROM notebook_items ni
           LEFT JOIN books b ON b.id = ni.book_id
           LEFT JOIN dict_entries d ON d.word = lower(ni.word)
           LEFT JOIN review_states rs ON rs.user_id = ? AND lower(rs.word) = lower(ni.word)
           WHERE ni.notebook_id = ?
           ORDER BY ni.created_at DESC`
        )
        .all(req.authUser!.id, nbId) as any[];

      res.json({
        notebook: { id: nb.id, name: nb.name, isDefault: nb.is_default === 1 },
        items: items.map((it) => ({
          id: it.id,
          word: it.word,
          ipa: it.ipa,
          zh: it.zh,
          bookId: it.book_id,
          bookTitle: it.book_title || '',
          pageNo: it.page_no,
          contextSentence: it.context_sentence,
          note: it.note,
          audioPath: it.audio_path || '',
          createdAt: it.created_at,
          review: it.next_review_at
            ? {
                repetitions: it.repetitions,
                intervalDays: it.interval_days,
                nextReviewAt: it.next_review_at,
              }
            : null,
        })),
      });
    })
  );

  router.post(
    '/notebooks/:id/items',
    asyncHandler((req, res) => {
      const nbId = Number(req.params.id);
      const uid = req.authUser!.id;
      const nb = req.db
        .prepare('SELECT id FROM notebooks WHERE id = ? AND user_id = ?')
        .get(nbId, uid);
      if (!nb) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');

      const word = String(req.body?.word || '').trim().toLowerCase().slice(0, 64);
      if (!word) throw new AppError(400, 'INVALID_INPUT', '单词不能为空');
      const ipa = String(req.body?.ipa || '').trim().slice(0, 120);
      const zh = String(req.body?.zh || '').trim().slice(0, 300);
      const bookId = req.body?.bookId ? String(req.body.bookId).trim() : null;
      if (bookId && !req.db.prepare('SELECT 1 FROM books WHERE id = ?').get(bookId)) {
        throw new AppError(404, 'BOOK_NOT_FOUND', '关联的绘本不存在');
      }
      const pageNo = Number.isInteger(Number(req.body?.pageNo)) ? Number(req.body.pageNo) : null;
      const contextSentence = String(req.body?.contextSentence || '').trim().slice(0, 400);
      const note = String(req.body?.note || '').trim().slice(0, 400);

      let itemId = 0;
      req.db.transaction(() => {
        req.db
          .prepare(
            `INSERT INTO notebook_items (notebook_id, word, ipa, zh, book_id, page_no, context_sentence, note)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(notebook_id, word) DO UPDATE SET
               ipa = CASE WHEN excluded.ipa != '' THEN excluded.ipa ELSE notebook_items.ipa END,
               zh = CASE WHEN excluded.zh != '' THEN excluded.zh ELSE notebook_items.zh END,
               book_id = COALESCE(excluded.book_id, notebook_items.book_id),
               page_no = COALESCE(excluded.page_no, notebook_items.page_no),
               context_sentence = CASE WHEN excluded.context_sentence != '' THEN excluded.context_sentence ELSE notebook_items.context_sentence END,
               note = CASE WHEN excluded.note != '' THEN excluded.note ELSE notebook_items.note END`
          )
          .run(nbId, word, ipa, zh, bookId, pageNo, contextSentence, note);
        const row = req.db
          .prepare('SELECT id FROM notebook_items WHERE notebook_id = ? AND lower(word) = lower(?)')
          .get(nbId, word) as { id: number };
        itemId = row.id;
        req.db
          .prepare('INSERT OR IGNORE INTO review_states (user_id, word) VALUES (?, ?)')
          .run(uid, word);
      })();

      res.status(201).json({ ok: true, id: itemId, word });
    })
  );

  router.delete(
    '/notebooks/:id/items/:itemId',
    asyncHandler((req, res) => {
      const nbId = Number(req.params.id);
      const itemId = Number(req.params.itemId);
      const nb = req.db
        .prepare('SELECT id FROM notebooks WHERE id = ? AND user_id = ?')
        .get(nbId, req.authUser!.id);
      if (!nb) throw new AppError(404, 'NOTEBOOK_NOT_FOUND', '生词本不存在');
      req.db.prepare('DELETE FROM notebook_items WHERE id = ? AND notebook_id = ?').run(itemId, nbId);
      res.json({ ok: true });
    })
  );

  router.get(
    '/review/due',
    asyncHandler((req, res) => {
      const uid = req.authUser!.id;
      const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20) || 20));
      const rows = req.db
        .prepare(
          `SELECT rs.word, rs.ease_factor, rs.interval_days, rs.repetitions, rs.lapses, rs.next_review_at,
                  d.ipa_json, d.zh_json, d.audio_path, d.clip_audio_path, d.clip_start, d.clip_end,
                  (SELECT ni.zh FROM notebook_items ni JOIN notebooks n ON n.id = ni.notebook_id
                   WHERE n.user_id = rs.user_id AND lower(ni.word) = lower(rs.word) ORDER BY ni.id DESC LIMIT 1) AS saved_zh,
                  (SELECT ni.context_sentence FROM notebook_items ni JOIN notebooks n ON n.id = ni.notebook_id
                   WHERE n.user_id = rs.user_id AND lower(ni.word) = lower(rs.word) ORDER BY ni.id DESC LIMIT 1) AS context_sentence,
                  (SELECT ni.book_id FROM notebook_items ni JOIN notebooks n ON n.id = ni.notebook_id
                   WHERE n.user_id = rs.user_id AND lower(ni.word) = lower(rs.word) ORDER BY ni.id DESC LIMIT 1) AS book_id
           FROM review_states rs
           LEFT JOIN dict_entries d ON d.word = lower(rs.word)
           WHERE rs.user_id = ? AND rs.next_review_at <= datetime('now')
           ORDER BY rs.next_review_at ASC
           LIMIT ?`
        )
        .all(uid, limit) as any[];

      res.json({
        due: rows.map((r) => ({
          word: r.word,
          ipa: JSON.parse(r.ipa_json || '[]'),
          zh: r.saved_zh ? [r.saved_zh] : JSON.parse(r.zh_json || '[]'),
          audioPath: r.audio_path || '',
          contextSentence: r.context_sentence || '',
          bookId: r.book_id || null,
          easeFactor: r.ease_factor,
          intervalDays: r.interval_days,
          repetitions: r.repetitions,
          lapses: r.lapses,
          nextReviewAt: r.next_review_at,
        })),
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

      req.db.prepare('INSERT OR IGNORE INTO review_states (user_id, word) VALUES (?, ?)').run(uid, word);
      const cur = req.db
        .prepare('SELECT ease_factor, interval_days, repetitions, lapses FROM review_states WHERE user_id = ? AND word = ?')
        .get(uid, word) as any;

      const next = computeSm2(cur, rating);
      const offsetExpr = rating === 'again' ? '+10 minutes' : `+${next.interval} days`;

      req.db.transaction(() => {
        req.db
          .prepare(
            `UPDATE review_states
             SET ease_factor = ?, interval_days = ?, repetitions = ?, lapses = ?,
                 next_review_at = datetime('now', ?), last_reviewed_at = datetime('now')
             WHERE user_id = ? AND word = ?`
          )
          .run(next.ease, next.interval, next.reps, next.lapses, offsetExpr, uid, word);
        req.db
          .prepare('INSERT INTO review_logs (user_id, word, rating) VALUES (?, ?, ?)')
          .run(uid, word, rating);
      })();

      const updated = req.db
        .prepare('SELECT * FROM review_states WHERE user_id = ? AND word = ?')
        .get(uid, word) as any;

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
