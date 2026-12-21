import type { Request } from 'express';

export function normalizeIp(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('::ffff:')) return s.slice(7).slice(0, 64);
  if (s === '::1') return '127.0.0.1';
  return s.slice(0, 64);
}

export function getClientIp(req: Request): string {
  return normalizeIp(req.ip || req.socket?.remoteAddress || '');
}
