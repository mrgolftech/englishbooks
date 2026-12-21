import fs from 'fs';
import path from 'path';
import { Router } from 'express';

const MIME_MAP: Record<string, string> = {
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.srt': 'text/plain; charset=utf-8',
};

export function createMediaRouter(mediaDir: string): Router {
  const router = Router();
  const resolvedRoot = path.resolve(mediaDir);

  router.get('*', (req, res) => {
    let rawRel = '';
    try {
      rawRel = decodeURIComponent(req.path || '');
    } catch {
      res.status(400).json({ error: { code: 'BAD_PATH', message: '非法媒体路径' } });
      return;
    }

    if (rawRel.includes('\0') || rawRel.includes('..') || rawRel.includes('\\')) {
      res.status(403).json({ error: { code: 'FORBIDDEN_PATH', message: '禁止访问该路径' } });
      return;
    }

    const cleanRel = rawRel.replace(/^\/+/, '');
    const fullPath = path.resolve(resolvedRoot, cleanRel);
    const rootWithSep = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
    if (!fullPath.startsWith(rootWithSep)) {
      res.status(403).json({ error: { code: 'FORBIDDEN_PATH', message: '路径越界' } });
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const mime = MIME_MAP[ext];
    if (!mime) {
      res.status(403).json({ error: { code: 'UNSUPPORTED_MEDIA', message: '不允许的媒体类型' } });
      return;
    }

    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: { code: 'MEDIA_NOT_FOUND', message: '媒体文件不存在' } });
      return;
    }

    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) {
      res.status(404).json({ error: { code: 'MEDIA_NOT_FOUND', message: '媒体文件不存在' } });
      return;
    }

    const fileSize = stat.size;
    res.setHeader('Content-Type', mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const streamFile = (opts?: { start: number; end: number }) => {
      const stream = opts ? fs.createReadStream(fullPath, opts) : fs.createReadStream(fullPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ error: { code: 'MEDIA_READ_ERROR', message: '媒体读取失败' } });
        } else {
          res.destroy();
        }
      });
      res.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
      stream.pipe(res);
    };

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!m || (!m[1] && !m[2])) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }

      let start: number;
      let end: number;
      if (!m[1]) {
        const suffixLen = Number(m[2]);
        if (!Number.isSafeInteger(suffixLen) || suffixLen <= 0 || fileSize === 0) {
          res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
          return;
        }
        start = Math.max(0, fileSize - suffixLen);
        end = fileSize - 1;
      } else {
        start = Number(m[1]);
        end = m[2] ? Math.min(Number(m[2]), fileSize - 1) : fileSize - 1;
        if (
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) ||
          start < 0 ||
          start > end ||
          start >= fileSize
        ) {
          res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
          return;
        }
      }

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
      streamFile({ start, end });
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(fileSize));
    streamFile();
  });

  return router;
}
