import type Database from 'better-sqlite3';
import { config } from '../config';
import { stmt } from '../db/stmtCache';

export function resolveEffectiveMaxDevices(userMaxDevices: number | null | undefined): number {
  if (typeof userMaxDevices === 'number' && Number.isInteger(userMaxDevices) && userMaxDevices >= 0) {
    return userMaxDevices;
  }
  return config.maxActiveDevices;
}

/**
 * Enforce active device limit using LRU (evicts least-recently-seen devices first).
 * If keepDeviceId is provided, that device is always preserved and counts toward the limit.
 */
export function enforceActiveDeviceLimit(
  db: Database.Database,
  userId: number,
  maxDevices: number,
  keepDeviceId?: string
): number {
  if (!Number.isInteger(maxDevices) || maxDevices <= 0) return 0;

  const activeRows = stmt(
    db,
    `SELECT id, device_id
     FROM devices
     WHERE user_id = ? AND revoked_at IS NULL
     ORDER BY last_seen_at DESC, id DESC`
  ).all(userId) as Array<{ id: number; device_id: string }>;

  if (activeRows.length <= maxDevices) return 0;

  const keptIds = new Set<number>();
  if (keepDeviceId) {
    const keepRow = activeRows.find((r) => r.device_id === keepDeviceId);
    if (keepRow) keptIds.add(keepRow.id);
  }

  for (const row of activeRows) {
    if (keptIds.size >= maxDevices) break;
    keptIds.add(row.id);
  }

  const toEvict = activeRows.filter((r) => !keptIds.has(r.id)).map((r) => r.id);
  if (toEvict.length === 0) return 0;

  const placeholders = toEvict.map(() => '?').join(', ');
  const info = db
    .prepare(
      `UPDATE devices
       SET revoked_at = datetime('now'), session_nonce = ''
       WHERE id IN (${placeholders}) AND revoked_at IS NULL`
    )
    .run(...toEvict);

  return info.changes;
}
