import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors';
import { getClientIp } from '../utils/ip';
import { verifyAuthToken } from '../utils/jwt';

interface DbUserRow {
  id: number;
  username: string;
  display_name: string;
  email: string;
  role: 'admin' | 'member';
  status: 'active' | 'disabled';
  token_version: number;
  must_change_password: number;
}

interface DbDeviceRow {
  id: number;
  session_nonce: string;
  revoked_at: string | null;
}

const MUST_CHANGE_ALLOWED = new Set([
  'GET /api/auth/me',
  'PUT /api/auth/password',
  'POST /api/auth/logout',
  'GET /api/user/devices',
]);

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', '请先登录'));
    return;
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch {
    next(new AppError(401, 'TOKEN_INVALID', '登录凭证无效或已过期'));
    return;
  }

  const user = req.db
    .prepare(
      `SELECT id, username, display_name, email, role, status, token_version, must_change_password
       FROM users WHERE id = ?`
    )
    .get(payload.sub) as DbUserRow | undefined;

  if (!user || user.status !== 'active') {
    next(new AppError(401, 'ACCOUNT_DISABLED', '账号不存在或已被停用'));
    return;
  }

  if (user.token_version !== payload.tv) {
    next(new AppError(401, 'TOKEN_REVOKED', '登录状态已失效，请重新登录'));
    return;
  }

  const device = req.db
    .prepare('SELECT id, session_nonce, revoked_at FROM devices WHERE user_id = ? AND device_id = ?')
    .get(user.id, payload.did) as DbDeviceRow | undefined;

  if (!device || device.revoked_at !== null || !device.session_nonce || device.session_nonce !== payload.jti) {
    next(new AppError(401, 'DEVICE_REVOKED', '当前设备会话已失效，请重新登录'));
    return;
  }

  const ip = getClientIp(req);
  req.db
    .prepare(
      `UPDATE devices
       SET last_seen_at = strftime('%Y-%m-%d %H:%M:%f', 'now'),
           ip_address = CASE WHEN ? != '' THEN ? ELSE ip_address END
       WHERE id = ?`
    )
    .run(ip, ip, device.id);

  const mustChangePassword = user.must_change_password === 1;
  req.authUser = {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    email: user.email || '',
    role: user.role,
    tokenVersion: user.token_version,
    deviceId: payload.did,
    mustChangePassword,
  };

  if (mustChangePassword) {
    const cleanPath = (req.originalUrl || '').split('?')[0].replace(/\/+$/, '');
    const key = `${req.method.toUpperCase()} ${cleanPath}`;
    if (!MUST_CHANGE_ALLOWED.has(key)) {
      next(new AppError(403, 'PASSWORD_CHANGE_REQUIRED', '当前账号必须先修改初始密码后才能继续使用'));
      return;
    }
  }

  next();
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
