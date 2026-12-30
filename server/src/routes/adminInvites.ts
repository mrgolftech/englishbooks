import crypto from 'crypto';
import { Router } from 'express';
import type Database from 'better-sqlite3';
import { stmt } from '../db/stmtCache';
import { AppError, asyncHandler } from '../utils/errors';
import { getClientIp } from '../utils/ip';
import { parsePositiveIntId } from '../utils/sql';

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) raw += alphabet[bytes[i] % alphabet.length];
  return `EB-${raw.slice(0, 4)}-${raw.slice(4)}`;
}

function resolveInviteStatus(row: any): 'active' | 'revoked' | 'expired' | 'exhausted' {
  if (row.revoked_at) return 'revoked';
  if (row.expires_at && row.expires_at <= new Date().toISOString().replace('T', ' ').slice(0, 19)) {
    return 'expired';
  }
  if (row.used_count >= row.max_uses) return 'exhausted';
  return 'active';
}

export function attachAdminInviteRoutes(
  router: Router,
  writeAudit: (
    db: Database.Database,
    adminId: number,
    action: string,
    targetUserId: number | null,
    detail: Record<string, unknown>,
    ipAddress: string
  ) => void
): void {
  router.get(
    '/invites',
    asyncHandler((req, res) => {
      const rows = stmt(
        req.db,
        `SELECT ic.*, u.username AS created_by_username,
                (SELECT GROUP_CONCAT(ru.username, ', ') FROM users ru WHERE ru.invite_code_id = ic.id) AS used_by_users
         FROM invite_codes ic
         LEFT JOIN users u ON u.id = ic.created_by
         ORDER BY ic.id DESC LIMIT 100`
      ).all() as any[];

      res.json({
        invites: rows.map((r) => ({
          id: r.id,
          code: r.code,
          note: r.note,
          maxUses: r.max_uses,
          usedCount: r.used_count,
          expiresAt: r.expires_at,
          revokedAt: r.revoked_at,
          status: resolveInviteStatus(r),
          createdByUsername: r.created_by_username || '-',
          usedByUsers: r.used_by_users || '',
          createdAt: r.created_at,
        })),
      });
    })
  );

  router.post(
    '/invites',
    asyncHandler((req, res) => {
      const note = String(req.body?.note || '').trim().slice(0, 80);
      const rawMax = req.body?.maxUses === undefined || req.body?.maxUses === '' ? 1 : Number(req.body.maxUses);
      if (!Number.isInteger(rawMax) || rawMax < 1 || rawMax > 100) {
        throw new AppError(400, 'INVALID_INPUT', '可用次数需为 1 至 100 之间的整数');
      }

      let expiresAt: string | null = null;
      if (req.body?.expiresInDays !== undefined && req.body?.expiresInDays !== null && req.body?.expiresInDays !== '') {
        const days = Number(req.body.expiresInDays);
        if (!Number.isFinite(days) || days < 1 || days > 365) {
          throw new AppError(400, 'INVALID_INPUT', '有效期天数需为 1 至 365 之间');
        }
        expiresAt = new Date(Date.now() + Math.round(days) * 86400 * 1000).toISOString().replace('T', ' ').slice(0, 19);
      }

      const custom = String(req.body?.code || '').trim().toUpperCase();
      let code = custom || generateInviteCode();
      if (custom && !/^[A-Z0-9_-]{4,32}$/.test(custom)) {
        throw new AppError(400, 'INVALID_INPUT', '自定义邀请码需为 4-32 位字母、数字、下划线或连字符');
      }
      if (stmt(req.db, 'SELECT 1 FROM invite_codes WHERE code = ?').get(code)) {
        if (custom) throw new AppError(409, 'INVITE_CODE_EXISTS', '该邀请码已存在');
        code = generateInviteCode();
      }

      const ip = getClientIp(req);
      let inviteId = 0;
      req.db.transaction(() => {
        const info = stmt(
          req.db,
          'INSERT INTO invite_codes (code, note, max_uses, expires_at, created_by) VALUES (?, ?, ?, ?, ?)'
        ).run(code, note, rawMax, expiresAt, req.authUser!.id);
        inviteId = Number(info.lastInsertRowid);
        writeAudit(req.db, req.authUser!.id, 'create_invite', null, { code, maxUses: rawMax, expiresAt, note }, ip);
      })();

      res.status(201).json({
        invite: { id: inviteId, code, note, maxUses: rawMax, usedCount: 0, expiresAt, revokedAt: null, status: 'active' },
      });
    })
  );

  router.delete(
    '/invites/:id',
    asyncHandler((req, res) => {
      const id = parsePositiveIntId(req.params.id, '邀请码 ID');
      const row = stmt(req.db, 'SELECT id, code, revoked_at FROM invite_codes WHERE id = ?').get(id) as any;
      if (!row) throw new AppError(404, 'INVITE_NOT_FOUND', '邀请码不存在');
      if (row.revoked_at) throw new AppError(400, 'ALREADY_REVOKED', '该邀请码已作废');

      const ip = getClientIp(req);
      req.db.transaction(() => {
        stmt(req.db, "UPDATE invite_codes SET revoked_at = datetime('now') WHERE id = ?").run(id);
        writeAudit(req.db, req.authUser!.id, 'revoke_invite', null, { code: row.code }, ip);
      })();
      res.json({ ok: true });
    })
  );
}
