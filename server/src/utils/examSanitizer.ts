import type { CourseMediaMode } from '../config';
import { resolveCourseMedia } from './courseMedia';

const ALLOWED_TAGS = new Set([
  'p', 'br', 'span', 'b', 'i', 'strong', 'em', 'u', 'sub', 'sup', 'img', 'audio', 'div',
]);

function isSafeMediaUrl(raw: string): boolean {
  const s = raw.trim();
  return s.startsWith('https://') || s.startsWith('/course-media/') || s.startsWith('/media/');
}

function escapeAttr(val: string): string {
  return val.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function resolveExamAsset(
  relPath: string | null | undefined,
  mediaMap: Record<string, string>,
  mode: CourseMediaMode,
  localOk: boolean
): { url: string; fallbackUrl: string } {
  const rel = String(relPath || '').trim();
  if (!rel) return { url: '', fallbackUrl: '' };
  if (rel.startsWith('http://') || rel.startsWith('https://')) {
    return { url: rel, fallbackUrl: '' };
  }
  const cdn = mediaMap[rel] || '';
  return resolveCourseMedia(rel, cdn, mode, localOk);
}

export function sanitizeExamHtml(
  rawHtml: string | null | undefined,
  mediaMap: Record<string, string>,
  mode: CourseMediaMode,
  localOk: boolean
): string {
  if (!rawHtml) return '';
  let html = String(rawHtml)
    .replace(/<(script|style|iframe|object|embed|svg|form|input|textarea|button)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|form|input|textarea|button)[^>]*\/?>/gi, '');

  html = html.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (full, tagRaw: string, attrs: string) => {
    const tag = tagRaw.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (full.startsWith('</')) return tag === 'br' || tag === 'img' ? '' : `</${tag}>`;
    if (tag === 'br') return '<br />';

    if (tag === 'img') {
      const srcM = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawSrc = (srcM?.[1] || srcM?.[2] || srcM?.[3] || '').trim();
      const resolved = resolveExamAsset(rawSrc, mediaMap, mode, localOk);
      if (!resolved.url || !isSafeMediaUrl(resolved.url)) return '';
      const altM = attrs.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const alt = escapeAttr((altM?.[1] || altM?.[2] || '').slice(0, 80));
      const fbAttr = resolved.fallbackUrl && isSafeMediaUrl(resolved.fallbackUrl)
        ? ` data-fallback="${escapeAttr(resolved.fallbackUrl)}"`
        : '';
      return `<img src="${escapeAttr(resolved.url)}"${fbAttr} alt="${alt}" referrerpolicy="no-referrer" loading="lazy" />`;
    }

    if (tag === 'audio') {
      const srcM = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawSrc = (srcM?.[1] || srcM?.[2] || srcM?.[3] || '').trim();
      const resolved = resolveExamAsset(rawSrc, mediaMap, mode, localOk);
      if (!resolved.url || !isSafeMediaUrl(resolved.url)) return '';
      return `<audio controls preload="none" src="${escapeAttr(resolved.url)}" referrerpolicy="no-referrer"></audio>`;
    }

    return `<${tag}>`;
  });

  return html.trim();
}

export function normalizeExamPayload(
  rawPrimary: any,
  mode: CourseMediaMode,
  localOk: boolean
) {
  if (!rawPrimary) return null;
  const mediaMap: Record<string, string> = rawPrimary.media_map || {};
  const questions = (rawPrimary.questions || []).map((q: any, idx: number) => {
    const type = String(q.type || '1');
    const rawOptions = Array.isArray(q.option) ? q.option : [];
    const options = rawOptions.map((opt: any, oIdx: number) => {
      const letter = String.fromCharCode(65 + oIdx);
      if (typeof opt === 'string') {
        return {
          key: letter,
          html: sanitizeExamHtml(opt, mediaMap, mode, localOk),
          text: opt.replace(/<[^>]+>/g, '').trim(),
          image: null,
        };
      }
      const key = String(opt?.key || letter);
      const img = opt?.src ? resolveExamAsset(opt.src, mediaMap, mode, localOk) : null;
      const content = opt?.option_content ? sanitizeExamHtml(opt.option_content, mediaMap, mode, localOk) : '';
      return {
        key,
        html: content,
        text: String(opt?.option_content || '').replace(/<[^>]+>/g, '').trim(),
        image: img?.url ? img : null,
      };
    });

    const sonQuestions = Array.isArray(q.son_questions)
      ? q.son_questions.map((sq: any, sIdx: number) => ({
          id: String(sq.id || `${idx}-${sIdx}`),
          titleHtml: sanitizeExamHtml(sq.title, mediaMap, mode, localOk),
          answer: String(sq.answer || '').trim(),
        }))
      : [];

    return {
      id: String(q.id || idx + 1),
      index: idx + 1,
      type,
      titleHtml: sanitizeExamHtml(q.title, mediaMap, mode, localOk),
      titleRaw: String(q.title || ''),
      contentHtml: type === '801' ? sanitizeExamHtml(q.content, mediaMap, mode, localOk) : '',
      image: resolveExamAsset(q.image, mediaMap, mode, localOk),
      audio: resolveExamAsset(q.audio, mediaMap, mode, localOk),
      options,
      sonQuestions,
      answer: String(q.answer || '').trim(),
      descriptionHtml: sanitizeExamHtml(q.description, mediaMap, mode, localOk),
    };
  });

  return {
    examCode: String(rawPrimary.examcode || ''),
    title: String(rawPrimary.title || ''),
    questionCount: questions.length,
    questions,
  };
}
