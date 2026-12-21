import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', CSP_POLICY);
  next();
}

export function createLoginLimiter(disabled = false) {
  if (disabled) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: '登录尝试过于频繁，请 15 分钟后再试',
      },
    },
  });
}

export function createLoginAccountLimiter(disabled = false) {
  if (disabled) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const u = String(req.body?.username || '').trim().toLowerCase();
      return u ? `acct:${u}` : `ip:${req.ip || 'unknown'}`;
    },
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: '该账号登录尝试过于频繁，请 15 分钟后再试',
      },
    },
  });
}

export function createPasswordChangeLimiter(disabled = false) {
  if (disabled) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => (req.authUser ? `pwd:${req.authUser.id}` : `ip:${req.ip || 'unknown'}`),
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: '修改密码尝试过于频繁，请稍后再试',
      },
    },
  });
}

export function createRegisterLimiter(disabled = false) {
  if (disabled) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: '注册请求过于频繁，请 15 分钟后再试',
      },
    },
  });
}

export function createApiLimiter(disabled = false) {
  if (disabled) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: '当前 IP 请求过于频繁，请稍后再试',
      },
    },
  });
}
