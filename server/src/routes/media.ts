import path from 'path';
import { Router } from 'express';

const MIME_MAP: Record<string, string> = {
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.srt': 'text/plain; charset=utf-8',
};

export function createMediaRouter(mediaDir: string): Router {
  const router = Router();
  const hasRoot = Boolean(mediaDir && mediaDir.trim());
  const resolvedRoot = hasRoot ? path.resolve(mediaDir) : '';
  const rootWithSep = hasRoot
    ? resolvedRoot.endsWith(path.sep)
      ? resolvedRoot
      : resolvedRoot + path.sep
    : '';

  router.get('*', (req, res) => {
    if (!hasRoot) {
      res.status(404).json({ error: { code: 'MEDIA_NOT_FOUND', message: '本地离线媒体未挂载' } });
      return;
    }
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

    const fullPath = path.resolve(resolvedRoot, rawRel.replace(/^\/+/, ''));
    if (!fullPath.startsWith(rootWithSep)) {
      res.status(403).json({ error: { code: 'FORBIDDEN_PATH', message: '路径越界' } });
      return;
    }

    const mime = MIME_MAP[path.extname(fullPath).toLowerCase()];
    if (!mime) {
      res.status(403).json({ error: { code: 'UNSUPPORTED_MEDIA', message: '不允许的媒体类型' } });
      return;
    }

    const range = req.headers.range;
    if (range && !/^bytes=(\d+-\d*|-\d+)$/.test(range.trim())) {
      res.status(416).end();
      return;
    }

    res.setHeader('Content-Type', mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(fullPath, { dotfiles: 'deny', acceptRanges: true }, (err: any) => {
      if (!err || res.headersSent) return;
      if (err.status === 416) { res.status(416).end(); return; }
      if (err.code === 'ENOENT' || err.status === 404) {
        res.status(404).json({ error: { code: 'MEDIA_NOT_FOUND', message: '媒体文件不存在' } });
        return;
      }
      res.status(500).json({ error: { code: 'MEDIA_READ_ERROR', message: '媒体读取失败' } });
    });
  });

  return router;
}
