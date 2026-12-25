import fs from 'fs';
import type Database from 'better-sqlite3';
import { config, type CourseMediaMode } from '../config';
import { stmt } from '../db/stmtCache';

export interface ResolvedMedia {
  url: string;
  fallbackUrl: string;
}

const VALID_MODES = new Set<CourseMediaMode>(['cdn', 'local', 'hybrid']);

export function getCourseMediaMode(db: Database.Database): CourseMediaMode {
  try {
    const row = stmt(db, "SELECT value_json FROM system_settings WHERE key = 'course_media_mode'").get() as
      | { value_json: string }
      | undefined;
    if (row?.value_json) {
      const parsed = JSON.parse(row.value_json);
      if (typeof parsed === 'string' && VALID_MODES.has(parsed as CourseMediaMode)) {
        return parsed as CourseMediaMode;
      }
    }
  } catch {
    // ignore and fallback to config
  }
  return config.courseMediaMode;
}

export function setCourseMediaMode(
  db: Database.Database,
  mode: CourseMediaMode,
  adminId: number
): void {
  stmt(
    db,
    `INSERT INTO system_settings (key, value_json, updated_by, updated_at)
     VALUES ('course_media_mode', ?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_by = excluded.updated_by,
       updated_at = datetime('now')`
  ).run(JSON.stringify(mode), adminId);
}

export function isLocalCourseMediaReady(courseMediaDir: string): boolean {
  return Boolean(courseMediaDir) && fs.existsSync(courseMediaDir);
}

export function toLocalCourseMediaUrl(relPath: string): string {
  const clean = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean) return '';
  return `/course-media/${clean.split('/').map(encodeURIComponent).join('/')}`;
}

export function resolveCourseMedia(
  localPath: string | null | undefined,
  cdnUrl: string | null | undefined,
  mode: CourseMediaMode,
  localAvailable: boolean
): ResolvedMedia {
  const cdn = String(cdnUrl || '').trim();
  const local = localAvailable && localPath ? toLocalCourseMediaUrl(localPath) : '';

  if (mode === 'local') {
    return { url: local || cdn, fallbackUrl: cdn && local ? cdn : '' };
  }
  if (mode === 'hybrid') {
    return { url: cdn || local, fallbackUrl: cdn && local ? local : '' };
  }
  return { url: cdn || local, fallbackUrl: '' };
}
