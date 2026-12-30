import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { NextFunction, Request, Response } from 'express';

const MIN_BYTES = 1024;
const COMPRESSIBLE_RE = /json|text|javascript|xml|svg|manifest/i;
const SKIP_PREFIXES = ['/media/', '/course-media/'];

function pickEncoding(req: Request): 'br' | 'gzip' | null {
  const ae = String(req.headers['accept-encoding'] || '');
  if (!ae) return null;
  if (/\bbr\b/i.test(ae)) return 'br';
  if (/\bgzip\b/i.test(ae)) return 'gzip';
  return null;
}

function appendVary(res: Response): void {
  const prev = String(res.getHeader('Vary') || '');
  if (!/accept-encoding/i.test(prev)) {
    res.setHeader('Vary', prev ? `${prev}, Accept-Encoding` : 'Accept-Encoding');
  }
}

export function compressResponse(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'HEAD' || SKIP_PREFIXES.some((p) => req.path.startsWith(p))) {
    next();
    return;
  }
  const enc = pickEncoding(req);
  if (!enc) {
    next();
    return;
  }

  const origSend = res.send.bind(res);
  res.send = function patchedSend(body?: any): Response {
    if (
      res.headersSent ||
      res.getHeader('Content-Encoding') ||
      res.statusCode === 204 ||
      res.statusCode === 304 ||
      body == null
    ) {
      return origSend(body);
    }

    const buf = Buffer.isBuffer(body)
      ? body
      : typeof body === 'string'
        ? Buffer.from(body)
        : null;

    if (!buf || buf.length < MIN_BYTES) {
      return origSend(body);
    }

    const ct = String(res.getHeader('Content-Type') || 'text/html');
    if (!COMPRESSIBLE_RE.test(ct)) {
      return origSend(body);
    }

    appendVary(res);
    const compressed =
      enc === 'br'
        ? zlib.brotliCompressSync(buf, {
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
          })
        : zlib.gzipSync(buf, { level: 6 });

    res.setHeader('Content-Encoding', enc);
    res.setHeader('Content-Length', compressed.length);
    return origSend(compressed);
  };

  next();
}

const STATIC_MIME: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

export function servePrecompressed(rootDir: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const ext = path.extname(req.path).toLowerCase();
    const mime = STATIC_MIME[ext];
    if (!mime) {
      next();
      return;
    }
    const ae = String(req.headers['accept-encoding'] || '');
    const candidates: Array<{ ext: string; enc: string }> = [];
    if (/\bbr\b/i.test(ae)) candidates.push({ ext: '.br', enc: 'br' });
    if (/\bgzip\b/i.test(ae)) candidates.push({ ext: '.gz', enc: 'gzip' });

    const rel = req.path.replace(/^\/+/, '');
    if (!rel || rel.includes('..')) {
      next();
      return;
    }
    for (const c of candidates) {
      const full = path.join(rootDir, rel + c.ext);
      if (fs.existsSync(full)) {
        req.url = req.url.replace(req.path, req.path + c.ext);
        res.setHeader('Content-Encoding', c.enc);
        res.setHeader('Content-Type', mime);
        appendVary(res);
        break;
      }
    }
    next();
  };
}
