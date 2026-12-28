import type { CourseMediaMode } from '../config';
import { resolveCourseMedia } from './courseMedia';

const ALLOWED_TAGS = new Set([
  'p', 'br', 'span', 'b', 'i', 'strong', 'em', 'u', 'sub', 'sup', 'img', 'div',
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

function extractFirstAudio(
  rawHtml: string | null | undefined,
  mediaMap: Record<string, string>,
  mode: CourseMediaMode,
  localOk: boolean
): { url: string; fallbackUrl: string } | null {
  if (!rawHtml) return null;
  const m = String(rawHtml).match(/<audio\b([^>]*)>([\s\S]*?)<\/audio>|<audio\b([^>]*)\/?>/i);
  if (!m) return null;
  const attrs = m[1] || m[3] || '';
  const inner = m[2] || '';
  const srcM = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    || inner.match(/<source[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  const rawSrc = (srcM?.[1] || srcM?.[2] || srcM?.[3] || '').trim();
  const resolved = resolveExamAsset(rawSrc, mediaMap, mode, localOk);
  return resolved.url && isSafeMediaUrl(resolved.url) ? resolved : null;
}

export function sanitizeExamHtml(
  rawHtml: string | null | undefined,
  mediaMap: Record<string, string>,
  mode: CourseMediaMode,
  localOk: boolean,
  opts: { keepAudioChip?: boolean } = {}
): string {
  if (!rawHtml) return '';
  let html = String(rawHtml)
    .replace(/<(script|style|iframe|object|embed|svg|form|input|textarea|button)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|form|input|textarea|button)[^>]*\/?>/gi, '');

  const chips: string[] = [];
  html = html.replace(/<audio\b([^>]*)>([\s\S]*?)<\/audio>|<audio\b([^>]*)\/?>/gi, (_, a1 = '', inner = '', a2 = '') => {
    if (!opts.keepAudioChip) return '';
    const attrs = a1 || a2;
    const srcM = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
      || inner.match(/<source[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const rawSrc = (srcM?.[1] || srcM?.[2] || srcM?.[3] || '').trim();
    const resolved = resolveExamAsset(rawSrc, mediaMap, mode, localOk);
    if (!resolved.url || !isSafeMediaUrl(resolved.url)) return '';
    const fbAttr = resolved.fallbackUrl && isSafeMediaUrl(resolved.fallbackUrl)
      ? ` data-audio-fallback="${escapeAttr(resolved.fallbackUrl)}"`
      : '';
    const token = `__EB_AUDIO_${chips.length}__`;
    chips.push(`<span class="cl-exam-audio-chip" role="button" tabindex="0" aria-label="播放音频" data-audio-src="${escapeAttr(resolved.url)}"${fbAttr}></span>`);
    return token;
  });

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

    return `<${tag}>`;
  });

  chips.forEach((chip, i) => {
    html = html.replace(`__EB_AUDIO_${i}__`, chip);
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
          html: sanitizeExamHtml(opt, mediaMap, mode, localOk, { keepAudioChip: false }),
          text: opt.replace(/<[^>]+>/g, '').trim(),
          image: null,
          audio: extractFirstAudio(opt, mediaMap, mode, localOk),
        };
      }
      const key = String(opt?.key || letter);
      const img = opt?.src ? resolveExamAsset(opt.src, mediaMap, mode, localOk) : null;
      const optAudio = extractFirstAudio(opt?.option_content, mediaMap, mode, localOk)
        || (opt?.audio ? resolveExamAsset(opt.audio, mediaMap, mode, localOk) : null);
      const content = opt?.option_content
        ? sanitizeExamHtml(opt.option_content, mediaMap, mode, localOk, { keepAudioChip: false })
        : '';
      return {
        key,
        html: content,
        text: String(opt?.option_content || '').replace(/<[^>]+>/g, '').trim(),
        image: img?.url ? img : null,
        audio: optAudio?.url ? optAudio : null,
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
      titleHtml: sanitizeExamHtml(q.title, mediaMap, mode, localOk, { keepAudioChip: true }),
      titleRaw: String(q.title || ''),
      contentHtml: type === '801' ? sanitizeExamHtml(q.content, mediaMap, mode, localOk, { keepAudioChip: true }) : '',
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
