import type { NextFunction, Request, Response } from 'express';
import rateLimit, { type Options } from 'express-rate-limit';

const COURSE_CDN_HOSTS = [
  'https://cdnws.51tyty.com',
  'https://cdnws.lingshi.com',
  'https://cdnws.qipeiai.com',
  'https://cdnwstx.lingshi.com',
  'https://cdnwstxvo.lingshi.com',
  'https://cospc.51tyty.com',
  'https://res.iiiview.net',
  'https://vod.51tyty.com',
].join(' ');

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: ${COURSE_CDN_HOSTS}`,
  `media-src 'self' blob: ${COURSE_CDN_HOSTS}`,
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const NOOP = (_req: Request, _res: Response, next: NextFunction) => next();
const MIN15 = 15 * 60 * 1000;

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', CSP_POLICY);
  next();
}

function makeLimiter(disabled: boolean, windowMs: number, max: number, msg: string, extra?: Partial<Options>) {
  if (disabled) return NOOP;
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_REQUESTS', message: msg } },
    ...extra,
  });
}

export const createLoginLimiter = (disabled = false) =>
  makeLimiter(disabled, MIN15, 20, '登录尝试过于频繁，请 15 分钟后再试');

export const createLoginAccountLimiter = (disabled = false) =>
  makeLimiter(disabled, MIN15, 15, '该账号登录尝试过于频繁，请 15 分钟后再试', {
    keyGenerator: (req) => {
      const u = String(req.body?.username || '').trim().toLowerCase();
      return u ? `acct:${u}` : `ip:${req.ip || 'unknown'}`;
    },
  });

export const createPasswordChangeLimiter = (disabled = false) =>
  makeLimiter(disabled, MIN15, 10, '修改密码尝试过于频繁，请稍后再试', {
    keyGenerator: (req) => (req.authUser ? `pwd:${req.authUser.id}` : `ip:${req.ip || 'unknown'}`),
  });

export const createRegisterLimiter = (disabled = false) =>
  makeLimiter(disabled, MIN15, 10, '注册请求过于频繁，请 15 分钟后再试');

export const createApiLimiter = (disabled = false) =>
  makeLimiter(disabled, 60 * 1000, 180, '当前 IP 请求过于频繁，请稍后再试', {
    skip: (req) => req.path === '/health',
  });
