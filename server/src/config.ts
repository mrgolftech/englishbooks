import path from 'path';
import dotenv from 'dotenv';

export const PROJECT_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

function resolveFromRoot(value: string | undefined, fallback: string): string {
  const raw = (value || fallback).trim();
  return path.isAbsolute(raw) ? raw : path.resolve(PROJECT_ROOT, raw);
}

function parseTrustProxy(val: string | undefined): boolean | number | string {
  const raw = (val || '').trim();
  if (!raw || raw === '0' || raw.toLowerCase() === 'false') return false;
  if (raw.toLowerCase() === 'true') return true;
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 0) return num;
  return raw;
}

export function isWeakJwtSecret(secret: string): boolean {
  const s = (secret || '').trim();
  if (s.length < 32) return true;
  const lower = s.toLowerCase();
  return (
    lower.includes('change-this') ||
    lower.includes('dev-secret') ||
    lower.includes('default') ||
    lower.includes('secret-key')
  );
}

function parseNonNegativeInt(val: string | undefined, fallback: number): number {
  if (val === undefined || val.trim() === '') return fallback;
  const n = Number(val.trim());
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

export type CourseMediaMode = 'cdn' | 'local' | 'hybrid';

function parseCourseMediaMode(val: string | undefined): CourseMediaMode {
  const s = (val || '').trim().toLowerCase();
  if (s === 'local' || s === 'hybrid' || s === 'cdn') return s;
  return 'cdn';
}

export const config = {
  port: Number(process.env.PORT || 4100),
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  maxActiveDevices: parseNonNegativeInt(process.env.MAX_ACTIVE_DEVICES, 3),
  dbPath: resolveFromRoot(process.env.DB_PATH, './data/englishbooks.db'),
  coursesDbPath: resolveFromRoot(process.env.COURSES_DB_PATH, './data/courses.db'),
  mediaDir: resolveFromRoot(process.env.MEDIA_DIR, './media'),
  courseMediaDir: (process.env.COURSE_MEDIA_DIR || '').trim()
    ? resolveFromRoot(process.env.COURSE_MEDIA_DIR, '')
    : process.platform === 'win32'
      ? 'F:\\袋鼠培优\\data-export'
      : '',
  courseMediaMode: parseCourseMediaMode(process.env.COURSE_MEDIA_MODE),
  sourceBooksDir: resolveFromRoot(process.env.SOURCE_BOOKS_DIR, '../FivePictureBooks'),
  webDistDir: path.join(PROJECT_ROOT, 'web', 'dist'),
  jwtSecret: process.env.JWT_SECRET || 'englishbooks-dev-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  adminUsername: (process.env.ADMIN_USERNAME || 'admin').trim(),
  adminPassword: (process.env.ADMIN_PASSWORD || '').trim(),
  adminDisplayName: (process.env.ADMIN_DISPLAY_NAME || '管理员').trim(),
};
