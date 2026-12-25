import fs from 'fs';
import path from 'path';

export interface SrtCue {
  seq: number;
  start: number;
  end: number;
  en: string;
  cn: string;
}

export function cleanText(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

export function normalizeTitle(v: string): string {
  return cleanText(v)
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseSrtTime(ts: string): number {
  const m = ts.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return 0;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3]);
  const ms = Number(m[4].padEnd(3, '0'));
  return Number((h * 3600 + min * 60 + s + ms / 1000).toFixed(3));
}

export function parseSrtFile(filePath: string): SrtCue[] {
  if (!filePath || !fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const blocks = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split(/\n{2,}/);
  const cues: SrtCue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx < 0) continue;
    const parts = lines[timeIdx].split('-->');
    if (parts.length < 2) continue;
    const start = parseSrtTime(parts[0]);
    const end = parseSrtTime(parts[1]);
    const textLines = lines.slice(timeIdx + 1);
    if (!textLines.length) continue;
    const hasCjk = (s: string) => /[\u4e00-\u9fff]/.test(s);
    const enLines: string[] = [];
    const cnLines: string[] = [];
    for (const line of textLines) {
      if (hasCjk(line) && !/[A-Za-z]{3,}/.test(line)) cnLines.push(line);
      else if (hasCjk(line) && enLines.length > 0) cnLines.push(line);
      else enLines.push(line);
    }
    cues.push({
      seq: cues.length + 1,
      start,
      end,
      en: enLines.join('\n'),
      cn: cnLines.join('\n'),
    });
  }
  return cues;
}

export function readJsonSafe<T = any>(filePath: string): T | null {
  if (!filePath || !fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

export function resolveRel(baseDir: string, rel: string | null | undefined): string {
  if (!rel) return '';
  return path.join(baseDir, rel);
}

export function pickNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
