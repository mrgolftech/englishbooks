import { AppError } from './errors';

export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

export function parsePositiveIntId(raw: unknown, label = 'ID'): number {
  const s = String(raw ?? '').trim();
  if (!/^\d+$/.test(s)) {
    throw new AppError(400, 'INVALID_ID', `无效的${label}`);
  }
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n <= 0) {
    throw new AppError(400, 'INVALID_ID', `无效的${label}`);
  }
  return n;
}

/** Return 'YYYY-MM-DD HH:MM:SS' in UTC corresponding to 00:00:00 UTC+8 `daysAgo` days ago. */
export function cstDayStartUtc(daysAgo = 0): string {
  const cstNow = new Date(Date.now() + 8 * 3600_000);
  const utcMs = Date.UTC(cstNow.getUTCFullYear(), cstNow.getUTCMonth(), cstNow.getUTCDate() - daysAgo) - 8 * 3600_000;
  return new Date(utcMs).toISOString().replace('T', ' ').slice(0, 19);
}
