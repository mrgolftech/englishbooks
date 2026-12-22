import { Router } from 'express';
import { getCatalog } from '../db/catalogCache';
import { stmt } from '../db/stmtCache';
import { requireAuth } from '../middleware/auth';
import { AppError, asyncHandler } from '../utils/errors';

function buildCandidateWords(raw: string): string[] {
  const w = raw.trim().toLowerCase().replace(/^[^a-z0-9'-]+|[^a-z0-9'-]+$/g, '');
  if (!w) return [];
  const list = [w];
  if (w.endsWith("'s")) list.push(w.slice(0, -2));
  if (w.endsWith('ies') && w.length > 4) list.push(`${w.slice(0, -3)}y`);
  if (w.endsWith('es') && w.length > 3) list.push(w.slice(0, -2));
  if (w.endsWith('s') && w.length > 2) list.push(w.slice(0, -1));
  if (w.endsWith('ied') && w.length > 4) list.push(`${w.slice(0, -3)}y`);
  if (w.endsWith('ed') && w.length > 3) {
    list.push(w.slice(0, -2), w.slice(0, -1));
    if (w.length > 5 && w[w.length - 3] === w[w.length - 4]) list.push(w.slice(0, -3));
  }
  if (w.endsWith('ing') && w.length > 4) {
    const base = w.slice(0, -3);
    list.push(base, `${base}e`);
    if (base.length > 2 && base[base.length - 1] === base[base.length - 2]) list.push(base.slice(0, -1));
  }
  return Array.from(new Set(list));
}

export function createDictRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get(
    '/:word',
    asyncHandler((req, res) => {
      const candidates = buildCandidateWords(String(req.params.word || ''));
      if (candidates.length === 0) throw new AppError(400, 'INVALID_WORD', '请提供有效单词');

      const catalog = getCatalog(req.db);
      const bookId = typeof req.query.bookId === 'string' ? req.query.bookId.trim() : '';
      const pageNo = Number(req.query.pageNo);
      const hasPage = bookId.length > 0 && Number.isInteger(pageNo);

      let contextPatch: { phrase: string; zh: string } | null = null;
      let pageClip: { audioPath: string; startSec: number; endSec: number } | null = null;
      if (hasPage) {
        for (const cand of candidates) {
          const key = `${bookId}:${pageNo}:${cand}`;
          if (!contextPatch) contextPatch = catalog.patchByKey.get(key) || null;
          if (!pageClip) pageClip = catalog.clipByKey.get(key) || null;
          if (contextPatch && pageClip) break;
        }
      }

      let entry = null;
      let matchedWord = candidates[0];
      for (const cand of candidates) {
        const hit = catalog.dictByWord.get(cand);
        if (hit) {
          entry = hit;
          matchedWord = hit.word;
          break;
        }
      }

      const inNotebookRow = stmt(
        req.db,
        `SELECT ni.id, ni.notebook_id FROM notebook_items ni
         JOIN notebooks n ON n.id = ni.notebook_id
         WHERE n.user_id = ? AND lower(ni.word) = lower(?) LIMIT 1`
      ).get(req.authUser!.id, matchedWord) as { id: number; notebook_id: number } | undefined;

      res.json({
        query: candidates[0],
        matchedWord,
        found: Boolean(entry || contextPatch),
        entry,
        contextPatch,
        pageClip,
        savedItem: inNotebookRow ? { id: inNotebookRow.id, notebookId: inNotebookRow.notebook_id } : null,
      });
    })
  );

  return router;
}
