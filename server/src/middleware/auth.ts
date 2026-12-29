import type Database from 'better-sqlite3';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { stmt } from '../db/stmtCache';
import { AppError } from '../utils/errors';
import { getClientIp } from '../utils/ip';
import { verifyAuthToken } from '../utils/jwt';

interface CachedUser {
  id: number;
  username: string;
  displayName: string;
  email: string;
  role: 'admin' | 'member';
  status: 'active' | 'disabled';
  tokenVersion: number;
  mustChangePassword: boolean;
  expiresAt: number;
}

interface CachedDevice {
  id: number;
  sessionNonce: string;
  revoked: boolean;
  expiresAt: number;
}

interface AuthCacheState {
  users: Map<number, CachedUser>;
  devices: Map<string, CachedDevice>;
  pendingTouches: Map<number, { ts: string; ip: string }>;
  timer: NodeJS.Timeout;
}

const CACHE_TTL_MS = 60_000;
const FLUSH_INTERVAL_MS = 30_000;
const cacheByDb = new WeakMap<Database.Database, AuthCacheState>();

const MUST_CHANGE_ALLOWED = new Set([
  'GET /api/auth/me',
  'PUT /api/auth/password',
  'POST /api/auth/logout',
  'GET /api/user/devices',
]);

function nowUtcSql(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 23);
}

function getState(db: Database.Database): AuthCacheState {
  let state = cacheByDb.get(db);
  if (!state) {
    const timer = setInterval(() => flushDeviceTouches(db), FLUSH_INTERVAL_MS);
    timer.unref();
    state = { users: new Map(), devices: new Map(), pendingTouches: new Map(), timer };
    cacheByDb.set(db, state);
  }
  return state;
}

export function flushDeviceTouches(db: Database.Database): void {
  const state = cacheByDb.get(db);
  if (!state || state.pendingTouches.size === 0 || !db.open) return;
  const entries = Array.from(state.pendingTouches.entries());
  state.pendingTouches.clear();
  const upd = stmt(
    db,
    `UPDATE devices
     SET last_seen_at = ?,
         ip_address = CASE WHEN ? != '' THEN ? ELSE ip_address END
     WHERE id = ?`
  );
  db.transaction(() => {
    for (const [id, { ts, ip }] of entries) upd.run(ts, ip, ip, id);
  })();
}

export function invalidateAuthUser(db: Database.Database, userId: number): void {
  const state = cacheByDb.get(db);
  if (!state) return;
  state.users.delete(userId);
  const prefix = `${userId}:`;
  for (const key of state.devices.keys()) {
    if (key.startsWith(prefix)) state.devices.delete(key);
  }
}

export function invalidateAuthDevice(db: Database.Database, userId: number, deviceId: string): void {
  const state = cacheByDb.get(db);
  if (!state) return;
  state.devices.delete(`${userId}:${deviceId}`);
}

export const MEDIA_COOKIE_NAME = 'lr_media_token';

function parseCookieToken(cookieHeader: string | undefined): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === MEDIA_COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

export function setMediaSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    config.nodeEnv === 'production' ||
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
  const parts = [
    `${MEDIA_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=2592000',
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearMediaSessionCookie(res: Response): void {
  const parts = [
    `${MEDIA_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (config.nodeEnv === 'production') parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyRequestToken(req: Request, allowCookie: boolean, next: NextFunction): boolean {
  const header = req.headers.authorization || '';
  let token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token && allowCookie) token = parseCookieToken(req.headers.cookie);
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', '请先登录'));
    return false;
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch {
    next(new AppError(401, 'TOKEN_INVALID', '登录凭证无效或已过期'));
    return false;
  }

  const now = Date.now();
  const state = getState(req.db);

  let user = state.users.get(payload.sub);
  if (!user || user.expiresAt <= now) {
    const row = stmt(
      req.db,
      `SELECT id, username, display_name, email, role, status, token_version, must_change_password
       FROM users WHERE id = ?`
    ).get(payload.sub) as any;
    if (!row) {
      state.users.delete(payload.sub);
      next(new AppError(401, 'ACCOUNT_DISABLED', '账号不存在或已被停用'));
      return false;
    }
    user = {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      email: row.email || '',
      role: row.role,
      status: row.status,
      tokenVersion: row.token_version,
      mustChangePassword: row.must_change_password === 1,
      expiresAt: now + CACHE_TTL_MS,
    };
    state.users.set(payload.sub, user);
  }

  if (user.status !== 'active') {
    next(new AppError(401, 'ACCOUNT_DISABLED', '账号不存在或已被停用'));
    return false;
  }
  if (user.tokenVersion !== payload.tv) {
    next(new AppError(401, 'TOKEN_REVOKED', '登录状态已失效，请重新登录'));
    return false;
  }

  const devKey = `${user.id}:${payload.did}`;
  let device = state.devices.get(devKey);
  if (!device || device.expiresAt <= now) {
    const row = stmt(
      req.db,
      'SELECT id, session_nonce, revoked_at FROM devices WHERE user_id = ? AND device_id = ?'
    ).get(user.id, payload.did) as any;
    if (!row) {
      state.devices.delete(devKey);
      next(new AppError(401, 'DEVICE_REVOKED', '当前设备会话已失效，请重新登录'));
      return false;
    }
    device = {
      id: row.id,
      sessionNonce: row.session_nonce || '',
      revoked: row.revoked_at !== null,
      expiresAt: now + CACHE_TTL_MS,
    };
    state.devices.set(devKey, device);
  }

  if (device.revoked || !device.sessionNonce || device.sessionNonce !== payload.jti) {
    next(new AppError(401, 'DEVICE_REVOKED', '当前设备会话已失效，请重新登录'));
    return false;
  }

  state.pendingTouches.set(device.id, { ts: nowUtcSql(), ip: getClientIp(req) });

  req.authUser = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    role: user.role,
    tokenVersion: user.tokenVersion,
    deviceId: payload.did,
    mustChangePassword: user.mustChangePassword,
  };

  if (user.mustChangePassword) {
    const cleanPath = (req.originalUrl || '').split('?')[0].replace(/\/+$/, '');
    if (!MUST_CHANGE_ALLOWED.has(`${req.method.toUpperCase()} ${cleanPath}`)) {
      next(new AppError(403, 'PASSWORD_CHANGE_REQUIRED', '当前账号必须先修改初始密码后才能继续使用'));
      return false;
    }
  }
  return true;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (verifyRequestToken(req, false, next)) next();
}

export function requireMediaAuth(req: Request, _res: Response, next: NextFunction): void {
  if (verifyRequestToken(req, true, next)) next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.authUser) {
    next(new AppError(401, 'UNAUTHORIZED', '请先登录'));
    return;
  }
  if (req.authUser.role !== 'admin') {
    next(new AppError(403, 'FORBIDDEN', '仅管理员可执行此操作'));
    return;
  }
  next();
}
