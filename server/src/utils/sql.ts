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
