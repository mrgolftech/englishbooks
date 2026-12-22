import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { getCatalog } from '../db/catalogCache';
import { stmt } from '../db/stmtCache';
import { flushDeviceTouches, invalidateAuthDevice, invalidateAuthUser, requireAdmin, requireAuth } from '../middleware/auth';
import { enforceActiveDeviceLimit, resolveEffectiveMaxDevices } from '../utils/devices';
import { AppError, asyncHandler } from '../utils/errors';
import { getClientIp } from '../utils/ip';
import { escapeLike, parsePositiveIntId } from '../utils/sql';
import { normalizeAndValidateEmail } from '../utils/validation';
import { attachAdminInviteRoutes } from './adminInvites';

function parseOptionalMaxDevices(raw: unknown): number | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 50) {
    throw new AppError(400, 'INVALID_INPUT', '设备上限需为 0（不限）至 50 之间的整数，或留空沿用全局默认');
  }
  return n;
}

function writeAudit(
  db: Database.Database,
  adminId: number,
  action: string,
  targetUserId: number | null,
  detail: Record<string, unknown>,
  ipAddress = ''
): void {
  stmt(
    db,
    'INSERT INTO admin_audit_logs (admin_id, action, target_user_id, ip_address, detail_json) VALUES (?, ?, ?, ?, ?)'
  ).run(adminId, action, targetUserId, ipAddress, JSON.stringify(detail));
}

export function createAdminRouter(mediaDir: string): Router {
  const router = Router();
  router.use(requireAuth, requireAdmin);
  attachAdminInviteRoutes(router, writeAudit);

  router.get(
    '/overview',
    asyncHandler((req, res) => {
      const catalog = getCatalog(req.db);
      const r = stmt(
        req.db,
        `SELECT
           (SELECT COUNT(*) FROM users) AS total_users,
           (SELECT COUNT(*) FROM users WHERE status = 'active') AS active_users,
           (SELECT COUNT(*) FROM users WHERE status = 'disabled') AS disabled_users,
           (SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active') AS admin_users,
           (SELECT COUNT(*) FROM devices WHERE revoked_at IS NULL) AS active_devices,
           (SELECT COUNT(*) FROM invite_codes WHERE revoked_at IS NULL AND used_count < max_uses AND (expires_at IS NULL OR expires_at > datetime('now'))) AS active_invites,
           (SELECT COUNT(*) FROM (SELECT user_id FROM devices WHERE revoked_at IS NULL AND ip_address != '' GROUP BY user_id HAVING COUNT(DISTINCT ip_address) >= 2)) AS multi_ip_users,
           (SELECT COUNT(*) FROM reading_progress) AS total_reading_records,
           (SELECT COUNT(*) FROM notebook_items) AS total_vocab_items`
      ).get() as any;
      res.json({
        overview: {
          totalUsers: r.total_users,
          activeUsers: r.active_users,
          disabledUsers: r.disabled_users,
          adminUsers: r.admin_users,
          activeDevices: r.active_devices,
          activeInvites: r.active_invites,
          multiIpUsers: r.multi_ip_users,
          totalSeries: catalog.counts.seriesCount,
          totalBooks: catalog.counts.booksCount,
          totalReadingRecords: r.total_reading_records,
          totalVocabItems: r.total_vocab_items,
        },
      });
    })
  );

  router.get(
    '/users',
    asyncHandler((req, res) => {
      flushDeviceTouches(req.db);
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      const role = typeof req.query.role === 'string' ? req.query.role.trim() : 'all';
      const where: string[] = [];
      const params: unknown[] = [];

      if (q) {
        where.push(
          `(u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR u.last_login_ip LIKE ? ESCAPE '\\' OR u.registered_ip LIKE ? ESCAPE '\\' OR EXISTS (SELECT 1 FROM devices d2 WHERE d2.user_id = u.id AND d2.ip_address LIKE ? ESCAPE '\\'))`
        );
        const like = `%${escapeLike(q)}%`;
        params.push(like, like, like, like, like, like);
      }
      if (status === 'active' || status === 'disabled') {
        where.push('u.status = ?');
        params.push(status);
      }
      if (role === 'admin' || role === 'member') {
        where.push('u.role = ?');
        params.push(role);
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const rows = stmt(
        req.db,
        `SELECT u.id, u.username, u.display_name, u.email, u.role, u.status, u.must_change_password,
                u.max_devices, u.registered_ip, u.last_login_ip, u.last_login_at, u.created_at,
                ic.code AS invite_code,
                (SELECT COUNT(*) FROM devices d WHERE d.user_id = u.id AND d.revoked_at IS NULL) AS active_devices,
                (SELECT GROUP_CONCAT(DISTINCT d.ip_address) FROM devices d WHERE d.user_id = u.id AND d.revoked_at IS NULL AND d.ip_address != '') AS active_ips,
                (SELECT COUNT(*) FROM reading_progress rp WHERE rp.user_id = u.id) AS books_read
         FROM users u
         LEFT JOIN invite_codes ic ON ic.id = u.invite_code_id
         ${whereSql}
         ORDER BY u.id ASC`
      ).all(...params) as any[];

      res.json({
        users: rows.map((u) => {
          const activeIps = u.active_ips ? String(u.active_ips).split(',').filter(Boolean) : [];
          return {
            id: u.id,
            username: u.username,
            displayName: u.display_name,
            email: u.email || '',
            role: u.role,
            status: u.status,
            mustChangePassword: u.must_change_password === 1,
            maxDevices: u.max_devices,
            effectiveMaxDevices: resolveEffectiveMaxDevices(u.max_devices),
            inviteCode: u.invite_code || null,
            registeredIp: u.registered_ip || '',
            lastLoginIp: u.last_login_ip || activeIps[0] || '',
            activeIps,
            activeIpCount: activeIps.length,
            lastLoginAt: u.last_login_at,
            createdAt: u.created_at,
            activeDevices: u.active_devices,
            booksRead: u.books_read,
          };
        }),
      });
    })
  );

  router.post(
    '/users',
    asyncHandler((req, res) => {
      const username = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      const displayName = String(req.body?.displayName || username).trim().slice(0, 40);
      const email = normalizeAndValidateEmail(req.body?.email, false);
      const role = req.body?.role === 'admin' ? 'admin' : 'member';
      const mustChangePassword = req.body?.mustChangePassword ? 1 : 0;
      const maxDevices = parseOptionalMaxDevices(req.body?.maxDevices) ?? null;

      if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
        throw new AppError(400, 'INVALID_USERNAME', '用户名需为 3-32 位字母、数字、下划线或点');
      }
      if (password.length < 6 || password.length > 72) {
        throw new AppError(400, 'WEAK_PASSWORD', '初始密码长度需为 6 至 72 位');
      }
      if (stmt(req.db, 'SELECT 1 FROM users WHERE username = ?').get(username)) {
        throw new AppError(409, 'USERNAME_EXISTS', '该用户名已存在');
      }
      if (email && stmt(req.db, 'SELECT 1 FROM users WHERE lower(email) = lower(?)').get(email)) {
        throw new AppError(409, 'EMAIL_EXISTS', '该邮箱已被其他账号使用');
      }

      const hash = bcrypt.hashSync(password, 10);
      let newUserId = 0;
      req.db.transaction(() => {
        const info = stmt(
          req.db,
          `INSERT INTO users (username, password_hash, display_name, email, role, status, must_change_password, max_devices, created_by)
           VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`
        ).run(username, hash, displayName, email, role, mustChangePassword, maxDevices, req.authUser!.id);
        newUserId = Number(info.lastInsertRowid);
        stmt(req.db, 'INSERT OR IGNORE INTO user_preferences (user_id) VALUES (?)').run(newUserId);
        stmt(req.db, "INSERT INTO notebooks (user_id, name, is_default) VALUES (?, '默认生词本', 1)").run(newUserId);
        writeAudit(req.db, req.authUser!.id, 'create_user', newUserId, { username, displayName, email, role, maxDevices }, getClientIp(req));
      })();

      res.status(201).json({
        user: {
          id: newUserId,
          username,
          displayName,
          email,
          role,
          status: 'active',
          mustChangePassword: mustChangePassword === 1,
          maxDevices,
          effectiveMaxDevices: resolveEffectiveMaxDevices(maxDevices),
        },
      });
    })
  );

  router.patch(
    '/users/:id',
    asyncHandler((req, res) => {
      const targetId = parsePositiveIntId(req.params.id, '用户 ID');
      const target = stmt(req.db, 'SELECT * FROM users WHERE id = ?').get(targetId) as any;
      if (!target) throw new AppError(404, 'USER_NOT_FOUND', '用户不存在');

      const nextDisplayName =
        typeof req.body?.displayName === 'string' && req.body.displayName.trim()
          ? req.body.displayName.trim().slice(0, 40)
          : target.display_name;
      const hasEmailField = req.body && Object.prototype.hasOwnProperty.call(req.body, 'email');
      const nextEmail = hasEmailField ? normalizeAndValidateEmail(req.body.email, false) : target.email || '';
      if (nextEmail && stmt(req.db, 'SELECT 1 FROM users WHERE lower(email) = lower(?) AND id != ?').get(nextEmail, targetId)) {
        throw new AppError(409, 'EMAIL_EXISTS', '该邮箱已被其他账号使用');
      }
      const nextRole = req.body?.role === 'admin' || req.body?.role === 'member' ? req.body.role : target.role;
      const nextStatus = req.body?.status === 'active' || req.body?.status === 'disabled' ? req.body.status : target.status;
      const parsedMax = parseOptionalMaxDevices(req.body?.maxDevices);
      const nextMaxDevices = parsedMax !== undefined ? parsedMax : target.max_devices;

      const losingAdmin = target.role === 'admin' && target.status === 'active' && (nextRole !== 'admin' || nextStatus !== 'active');
      if (losingAdmin) {
        const otherAdmins = (
          stmt(req.db, "SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND status = 'active' AND id != ?").get(targetId) as { c: number }
        ).c;
        if (otherAdmins === 0) throw new AppError(400, 'LAST_ADMIN_PROTECTED', '不能停用或降级系统中最后一个活跃管理员');
      }

      const bumpTv = nextStatus === 'disabled' || nextRole !== target.role ? 1 : 0;
      const effectiveLimit = resolveEffectiveMaxDevices(nextMaxDevices);
      let evictedDevices = 0;

      flushDeviceTouches(req.db);
      req.db.transaction(() => {
        stmt(
          req.db,
          `UPDATE users
           SET display_name = ?, email = ?, role = ?, status = ?, max_devices = ?, token_version = token_version + ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextDisplayName, nextEmail, nextRole, nextStatus, nextMaxDevices, bumpTv, targetId);
        if (nextStatus === 'disabled') {
          stmt(req.db, "UPDATE devices SET revoked_at = datetime('now'), session_nonce = '' WHERE user_id = ? AND revoked_at IS NULL").run(targetId);
        } else if (parsedMax !== undefined && effectiveLimit > 0) {
          evictedDevices = enforceActiveDeviceLimit(req.db, targetId, effectiveLimit);
        }
        writeAudit(
          req.db,
          req.authUser!.id,
          'update_user',
          targetId,
          { role: nextRole, status: nextStatus, displayName: nextDisplayName, email: nextEmail, maxDevices: nextMaxDevices, evictedDevices },
          getClientIp(req)
        );
      })();
      invalidateAuthUser(req.db, targetId);

      res.json({
        user: {
          id: targetId,
          username: target.username,
          displayName: nextDisplayName,
          email: nextEmail,
          role: nextRole,
          status: nextStatus,
          maxDevices: nextMaxDevices,
          effectiveMaxDevices: effectiveLimit,
        },
        evictedDevices,
      });
    })
  );

  router.post(
    '/users/:id/reset-password',
    asyncHandler((req, res) => {
      const targetId = parsePositiveIntId(req.params.id, '用户 ID');
      const newPassword = String(req.body?.newPassword || '');
      const mustChangePassword = req.body?.mustChangePassword === false ? 0 : 1;
      if (newPassword.length < 6 || newPassword.length > 72) {
        throw new AppError(400, 'WEAK_PASSWORD', '新密码长度需为 6 至 72 位');
      }
      const target = stmt(req.db, 'SELECT id, username FROM users WHERE id = ?').get(targetId) as any;
      if (!target) throw new AppError(404, 'USER_NOT_FOUND', '用户不存在');

      const hash = bcrypt.hashSync(newPassword, 10);
      req.db.transaction(() => {
        stmt(
          req.db,
          "UPDATE users SET password_hash = ?, token_version = token_version + 1, must_change_password = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(hash, mustChangePassword, targetId);
        stmt(req.db, "UPDATE devices SET revoked_at = datetime('now'), session_nonce = '' WHERE user_id = ? AND revoked_at IS NULL").run(targetId);
        writeAudit(req.db, req.authUser!.id, 'reset_password', targetId, { username: target.username }, getClientIp(req));
      })();
      invalidateAuthUser(req.db, targetId);
      res.json({ ok: true });
    })
  );

  router.get(
    '/users/:id/devices',
    asyncHandler((req, res) => {
      flushDeviceTouches(req.db);
      const targetId = parsePositiveIntId(req.params.id, '用户 ID');
      if (!stmt(req.db, 'SELECT 1 FROM users WHERE id = ?').get(targetId)) {
        throw new AppError(404, 'USER_NOT_FOUND', '用户不存在');
      }
      const rows = stmt(
        req.db,
        `SELECT device_id, device_name, device_type, ip_address, revoked_at, last_seen_at, created_at
         FROM devices WHERE user_id = ? ORDER BY last_seen_at DESC`
      ).all(targetId) as any[];
      res.json({
        devices: rows.map((d) => ({
          deviceId: d.device_id,
          deviceName: d.device_name,
          deviceType: d.device_type,
          ipAddress: d.ip_address,
          revokedAt: d.revoked_at,
          lastSeenAt: d.last_seen_at,
          createdAt: d.created_at,
        })),
      });
    })
  );

  router.delete(
    '/users/:id/devices/:deviceId',
    asyncHandler((req, res) => {
      const targetId = parsePositiveIntId(req.params.id, '用户 ID');
      const deviceId = String(req.params.deviceId || '').trim();
      if (!stmt(req.db, 'SELECT 1 FROM users WHERE id = ?').get(targetId)) {
        throw new AppError(404, 'USER_NOT_FOUND', '用户不存在');
      }
      if (!deviceId) throw new AppError(400, 'INVALID_INPUT', '请指定设备 ID');

      req.db.transaction(() => {
        if (deviceId === 'all') {
          stmt(req.db, "UPDATE devices SET revoked_at = datetime('now'), session_nonce = '' WHERE user_id = ? AND revoked_at IS NULL").run(targetId);
          stmt(req.db, 'UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(targetId);
        } else {
          const info = stmt(
            req.db,
            "UPDATE devices SET revoked_at = datetime('now'), session_nonce = '' WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL"
          ).run(targetId, deviceId);
          if (info.changes === 0) throw new AppError(404, 'DEVICE_NOT_FOUND', '目标设备不存在或已下线');
        }
        writeAudit(req.db, req.authUser!.id, 'kick_device', targetId, { deviceId }, getClientIp(req));
      })();
      if (deviceId === 'all') invalidateAuthUser(req.db, targetId);
      else invalidateAuthDevice(req.db, targetId, deviceId);
      res.json({ ok: true });
    })
  );

  router.get(
    '/audit-logs',
    asyncHandler((req, res) => {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30) || 30));
      const rows = stmt(
        req.db,
        `SELECT a.id, a.action, a.ip_address, a.detail_json, a.created_at,
                au.username AS admin_username, tu.username AS target_username
         FROM admin_audit_logs a
         LEFT JOIN users au ON au.id = a.admin_id
         LEFT JOIN users tu ON tu.id = a.target_user_id
         ORDER BY a.id DESC LIMIT ?`
      ).all(limit) as any[];
      res.json({
        logs: rows.map((r) => ({
          id: r.id,
          action: r.action,
          adminUsername: r.admin_username || '-',
          targetUsername: r.target_username || '-',
          ipAddress: r.ip_address || '',
          detail: JSON.parse(r.detail_json || '{}'),
          createdAt: r.created_at,
        })),
      });
    })
  );

  router.get(
    '/content-health',
    asyncHandler((req, res) => {
      const catalog = getCatalog(req.db);
      let missingSample = 0;
      for (const b of catalog.books.slice(0, 10)) {
        for (const p of [b.coverPath, b.dubAudioPath, b.animAudioPath]) {
          if (p && !fs.existsSync(path.join(mediaDir, p))) missingSample++;
        }
      }
      res.json({
        health: {
          ...catalog.counts,
          mediaDirExists: fs.existsSync(mediaDir),
          sampleMissingFiles: missingSample,
        },
      });
    })
  );

  return router;
}
