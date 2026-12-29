import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { stmt } from '../db/stmtCache';
import {
  clearMediaSessionCookie,
  flushDeviceTouches,
  invalidateAuthDevice,
  invalidateAuthUser,
  requireAuth,
  setMediaSessionCookie,
} from '../middleware/auth';
import {
  createLoginAccountLimiter,
  createLoginLimiter,
  createPasswordChangeLimiter,
  createRegisterLimiter,
} from '../middleware/security';
import { enforceActiveDeviceLimit, resolveEffectiveMaxDevices } from '../utils/devices';
import { AppError, asyncHandler } from '../utils/errors';
import { getClientIp } from '../utils/ip';
import { signAuthToken } from '../utils/jwt';
import { normalizeAndValidateEmail } from '../utils/validation';

const DUMMY_BCRYPT_HASH = bcrypt.hashSync('englishbooks-dummy-timing-shield', 10);

function normalizeDeviceType(val: unknown): 'phone' | 'tablet' | 'desktop' {
  return val === 'phone' || val === 'tablet' || val === 'desktop' ? val : 'desktop';
}

export function createAuthRouter(disableRateLimit = false): Router {
  const router = Router();
  const loginLimiter = createLoginLimiter(disableRateLimit);
  const loginAccountLimiter = createLoginAccountLimiter(disableRateLimit);
  const passwordLimiter = createPasswordChangeLimiter(disableRateLimit);
  const registerLimiter = createRegisterLimiter(disableRateLimit);

  router.post(
    '/register',
    registerLimiter,
    asyncHandler((req, res) => {
      const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();
      const username = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      const displayName = String(req.body?.displayName || '').trim().slice(0, 40);

      if (!inviteCode) throw new AppError(400, 'INVITE_CODE_REQUIRED', '请输入有效的邀请码');
      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
        throw new AppError(400, 'INVALID_USERNAME', '用户名需为 3-32 位字母、数字、下划线或点');
      }
      if (!displayName) throw new AppError(400, 'DISPLAY_NAME_REQUIRED', '请输入显示昵称');
      const email = normalizeAndValidateEmail(req.body?.email, true);
      if (password.length < 6 || password.length > 72) {
        throw new AppError(400, 'WEAK_PASSWORD', '密码长度需为 6 至 72 位');
      }

      const invite = stmt(
        req.db,
        'SELECT id, code, note, max_uses, used_count, expires_at, revoked_at, created_by FROM invite_codes WHERE code = ?'
      ).get(inviteCode) as any;

      if (!invite || invite.revoked_at) throw new AppError(403, 'INVITE_INVALID', '邀请码无效或已作废');
      if (invite.expires_at && invite.expires_at <= new Date().toISOString().replace('T', ' ').slice(0, 19)) {
        throw new AppError(403, 'INVITE_EXPIRED', '该邀请码已过期');
      }
      if (invite.used_count >= invite.max_uses) throw new AppError(403, 'INVITE_EXHAUSTED', '该邀请码已达到使用次数上限');
      if (stmt(req.db, 'SELECT 1 FROM users WHERE username = ?').get(username)) {
        throw new AppError(409, 'USERNAME_EXISTS', '该用户名已被注册');
      }
      if (stmt(req.db, 'SELECT 1 FROM users WHERE lower(email) = lower(?)').get(email)) {
        throw new AppError(409, 'EMAIL_EXISTS', '该邮箱已被其他账号使用');
      }

      const deviceId =
        String(req.body?.deviceId || '').trim().slice(0, 80) ||
        `dev_${crypto.randomBytes(8).toString('hex')}`;
      const deviceName = String(req.body?.deviceName || 'Web 浏览器').trim().slice(0, 80);
      const deviceType = normalizeDeviceType(req.body?.deviceType);
      const ua = String(req.headers['user-agent'] || '').slice(0, 300);
      const ip = getClientIp(req);
      const sessionNonce = crypto.randomBytes(16).toString('hex');
      const hash = bcrypt.hashSync(password, 10);
      const effectiveMaxDevices = resolveEffectiveMaxDevices(null);
      let newUserId = 0;

      req.db.transaction(() => {
        const consumed = stmt(
          req.db,
          `UPDATE invite_codes SET used_count = used_count + 1
           WHERE id = ? AND revoked_at IS NULL
             AND (expires_at IS NULL OR expires_at > datetime('now'))
             AND used_count < max_uses`
        ).run(invite.id);
        if (consumed.changes === 0) throw new AppError(403, 'INVITE_EXHAUSTED', '该邀请码已被使用完或失效');

        const info = stmt(
          req.db,
          `INSERT INTO users (username, password_hash, display_name, email, role, status, invite_code_id, registered_ip, last_login_ip, last_login_at, created_by)
           VALUES (?, ?, ?, ?, 'member', 'active', ?, ?, ?, datetime('now'), ?)`
        ).run(username, hash, displayName, email, invite.id, ip, ip, invite.created_by || null);
        newUserId = Number(info.lastInsertRowid);
        stmt(req.db, 'INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)').run(newUserId);
        stmt(req.db, "INSERT INTO notebooks (user_id, name, is_default) VALUES (?, '默认生词本', 1)").run(newUserId);
        stmt(
          req.db,
          `INSERT INTO devices (user_id, device_id, device_name, device_type, user_agent, ip_address, session_nonce, revoked_at, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL, strftime('%Y-%m-%d %H:%M:%f', 'now'))`
        ).run(newUserId, deviceId, deviceName, deviceType, ua, ip, sessionNonce);
        stmt(
          req.db,
          'INSERT INTO admin_audit_logs (admin_id, action, target_user_id, ip_address, detail_json) VALUES (?, ?, ?, ?, ?)'
        ).run(
          invite.created_by || null,
          'invite_register',
          newUserId,
          ip,
          JSON.stringify({ username, displayName, email, inviteCode: invite.code, note: invite.note })
        );
      })();

      const token = signAuthToken({ sub: newUserId, role: 'member', tv: 1, did: deviceId, jti: sessionNonce });
      setMediaSessionCookie(req, res, token);
      res.status(201).json({
        token,
        deviceId,
        maxDevices: effectiveMaxDevices,
        evictedDevices: 0,
        user: { id: newUserId, username, displayName, email, role: 'member', mustChangePassword: false },
      });
    })
  );

  router.post(
    '/login',
    loginLimiter,
    loginAccountLimiter,
    asyncHandler((req, res) => {
      const username = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      if (!username || !password) throw new AppError(400, 'INVALID_INPUT', '请输入用户名和密码');

      const user = stmt(
        req.db,
        `SELECT id, username, password_hash, display_name, email, role, status, token_version, must_change_password, max_devices
         FROM users WHERE username = ?`
      ).get(username) as any;

      const pwdMatched = user
        ? bcrypt.compareSync(password, user.password_hash)
        : (bcrypt.compareSync(password, DUMMY_BCRYPT_HASH), false);

      if (!user || !pwdMatched) throw new AppError(401, 'INVALID_CREDENTIALS', '用户名或密码错误');
      if (user.status !== 'active') throw new AppError(403, 'ACCOUNT_DISABLED', '该账号已被停用，请联系管理员');

      const deviceId =
        String(req.body?.deviceId || '').trim().slice(0, 80) ||
        `dev_${crypto.randomBytes(8).toString('hex')}`;
      const deviceName = String(req.body?.deviceName || 'Web 浏览器').trim().slice(0, 80);
      const deviceType = normalizeDeviceType(req.body?.deviceType);
      const ua = String(req.headers['user-agent'] || '').slice(0, 300);
      const ip = getClientIp(req);
      const sessionNonce = crypto.randomBytes(16).toString('hex');
      const effectiveMaxDevices = resolveEffectiveMaxDevices(user.max_devices);
      let evictedDevices = 0;

      flushDeviceTouches(req.db);
      req.db.transaction(() => {
        stmt(
          req.db,
          "UPDATE users SET last_login_at = datetime('now'), last_login_ip = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(ip, user.id);
        stmt(
          req.db,
          `INSERT INTO devices (user_id, device_id, device_name, device_type, user_agent, ip_address, session_nonce, revoked_at, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL, strftime('%Y-%m-%d %H:%M:%f', 'now'))
           ON CONFLICT(user_id, device_id) DO UPDATE SET
             device_name = excluded.device_name,
             device_type = excluded.device_type,
             user_agent = excluded.user_agent,
             ip_address = excluded.ip_address,
             session_nonce = excluded.session_nonce,
             revoked_at = NULL,
             last_seen_at = strftime('%Y-%m-%d %H:%M:%f', 'now')`
        ).run(user.id, deviceId, deviceName, deviceType, ua, ip, sessionNonce);
        evictedDevices = enforceActiveDeviceLimit(req.db, user.id, effectiveMaxDevices, deviceId);
      })();
      invalidateAuthUser(req.db, user.id);

      const token = signAuthToken({
        sub: user.id,
        role: user.role,
        tv: user.token_version,
        did: deviceId,
        jti: sessionNonce,
      });
      setMediaSessionCookie(req, res, token);

      res.json({
        token,
        deviceId,
        maxDevices: effectiveMaxDevices,
        evictedDevices,
        user: {
          id: user.id,
          username: user.username,
          displayName: user.display_name,
          email: user.email || '',
          role: user.role,
          mustChangePassword: user.must_change_password === 1,
        },
      });
    })
  );

  router.post(
    '/logout',
    requireAuth,
    asyncHandler((req, res) => {
      const auth = req.authUser!;
      stmt(
        req.db,
        "UPDATE devices SET revoked_at = datetime('now'), session_nonce = '' WHERE user_id = ? AND device_id = ?"
      ).run(auth.id, auth.deviceId);
      invalidateAuthDevice(req.db, auth.id, auth.deviceId);
      clearMediaSessionCookie(res);
      res.json({ ok: true });
    })
  );

  router.get(
    '/me',
    requireAuth,
    asyncHandler((req, res) => {
      const auth = req.authUser!;
      const bearer = (req.headers.authorization || '').startsWith('Bearer ')
        ? (req.headers.authorization || '').slice(7).trim()
        : '';
      if (bearer && !auth.mustChangePassword) {
        setMediaSessionCookie(req, res, bearer);
      }
      const pref = stmt(req.db, 'SELECT * FROM user_preferences WHERE user_id = ?').get(auth.id) as any;
      const defaultNb = stmt(
        req.db,
        'SELECT id FROM notebooks WHERE user_id = ? ORDER BY is_default DESC, id ASC LIMIT 1'
      ).get(auth.id) as { id: number } | undefined;

      res.json({
        user: {
          id: auth.id,
          username: auth.username,
          displayName: auth.displayName,
          email: auth.email || '',
          role: auth.role,
          mustChangePassword: auth.mustChangePassword,
          deviceId: auth.deviceId,
        },
        defaultNotebookId: defaultNb?.id ?? null,
        preferences: pref
          ? {
              theme: pref.theme,
              layoutMode: pref.layout_mode,
              captionMode: pref.caption_mode,
              defaultTrack: pref.default_track,
              playbackRate: pref.playback_rate,
              autoTurnPage: pref.auto_turn_page === 1,
              coverStyle: pref.cover_style,
            }
          : null,
      });
    })
  );

  router.put(
    '/profile',
    requireAuth,
    asyncHandler((req, res) => {
      const displayName = String(req.body?.displayName || '').trim().slice(0, 40);
      if (!displayName) throw new AppError(400, 'INVALID_INPUT', '昵称不能为空');
      const hasEmailField = req.body && Object.prototype.hasOwnProperty.call(req.body, 'email');
      const nextEmail = hasEmailField
        ? normalizeAndValidateEmail(req.body.email, false)
        : req.authUser!.email || '';
      if (
        nextEmail &&
        stmt(req.db, 'SELECT 1 FROM users WHERE lower(email) = lower(?) AND id != ?').get(nextEmail, req.authUser!.id)
      ) {
        throw new AppError(409, 'EMAIL_EXISTS', '该邮箱已被其他账号使用');
      }
      stmt(req.db, "UPDATE users SET display_name = ?, email = ?, updated_at = datetime('now') WHERE id = ?").run(
        displayName,
        nextEmail,
        req.authUser!.id
      );
      invalidateAuthUser(req.db, req.authUser!.id);
      res.json({ ok: true, displayName, email: nextEmail });
    })
  );

  router.put(
    '/password',
    requireAuth,
    passwordLimiter,
    asyncHandler((req, res) => {
      const auth = req.authUser!;
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 6 || newPassword.length > 72) {
        throw new AppError(400, 'WEAK_PASSWORD', '新密码长度需为 6 至 72 位');
      }

      const row = stmt(req.db, 'SELECT password_hash, token_version FROM users WHERE id = ?').get(auth.id) as
        | { password_hash: string; token_version: number }
        | undefined;
      if (!row || !bcrypt.compareSync(currentPassword, row.password_hash)) {
        throw new AppError(400, 'WRONG_PASSWORD', '当前密码不正确');
      }

      const newHash = bcrypt.hashSync(newPassword, 10);
      const nextTv = row.token_version + 1;
      const nextNonce = crypto.randomBytes(16).toString('hex');

      req.db.transaction(() => {
        stmt(
          req.db,
          `UPDATE users SET password_hash = ?, token_version = ?, must_change_password = 0, updated_at = datetime('now')
           WHERE id = ?`
        ).run(newHash, nextTv, auth.id);
        stmt(req.db, 'UPDATE devices SET session_nonce = ? WHERE user_id = ? AND device_id = ?').run(
          nextNonce,
          auth.id,
          auth.deviceId
        );
        stmt(
          req.db,
          `UPDATE devices SET revoked_at = datetime('now'), session_nonce = ''
           WHERE user_id = ? AND device_id != ? AND revoked_at IS NULL`
        ).run(auth.id, auth.deviceId);
      })();
      invalidateAuthUser(req.db, auth.id);

      const token = signAuthToken({
        sub: auth.id,
        role: auth.role,
        tv: nextTv,
        did: auth.deviceId,
        jti: nextNonce,
      });
      setMediaSessionCookie(req, res, token);
      res.json({ ok: true, token });
    })
  );

  return router;
}
