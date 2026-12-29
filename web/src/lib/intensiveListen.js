function splitZhSentences(text) {
  return (String(text || '').match(/[^。！？；!?]+[。！？；!?]*[”’"'）)]*/g) || [])
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeEnQuotes(text) {
  return String(text || '')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseConsecutiveCaps(caps) {
  const out = [];
  for (const cap of caps) {
    const norm = cap.en.toLowerCase();
    const prev = out[out.length - 1];
    if (prev && prev.norm === norm) {
      prev.end = Math.max(prev.end, cap.end);
    } else {
      out.push({ ...cap, norm });
    }
  }
  return out.map(({ norm: _norm, ...rest }) => rest);
}

function findOwningPage(pages, startSec) {
  if (!Array.isArray(pages) || !pages.length) return null;
  let best = null;
  for (const p of pages) {
    if (p.isSilent || typeof p.animStart !== 'number') continue;
    const end = typeof p.animEnd === 'number' && p.animEnd > p.animStart ? p.animEnd : p.animStart + 12;
    if (startSec >= p.animStart - 0.8 && startSec <= end + 0.8) {
      return p;
    }
    if (startSec >= p.animStart - 0.8) best = p;
  }
  return best;
}

export function buildIntensiveListenLines(pages = [], animCaptions = [], track = 'anim') {
  const safePages = Array.isArray(pages) ? pages : [];
  const safeCaps = Array.isArray(animCaptions) ? animCaptions : [];

  if (track === 'anim' && safeCaps.length > 0) {
    const raw = safeCaps
      .map((item) => {
        if (Array.isArray(item)) {
          return {
            start: Number(item[0]),
            end: Number(item[1]),
            en: normalizeEnQuotes(item[2]),
          };
        }
        return {
          start: Number(item?.startSec ?? item?.start),
          end: Number(item?.endSec ?? item?.end),
          en: normalizeEnQuotes(item?.text ?? item?.en),
        };
      })
      .filter((x) => Number.isFinite(x.start) && x.en);

    const groups = [];
    for (const cap of raw) {
      const page = findOwningPage(safePages, cap.start);
      const key = page ? `p-${page.pageNo}` : 'none';
      const last = groups[groups.length - 1];
      if (last && last.key === key) {
        last.caps.push(cap);
      } else {
        groups.push({ key, page, caps: [cap] });
      }
    }

    const lines = [];
    for (const g of groups) {
      const collapsed = collapseConsecutiveCaps(g.caps).map((c) => ({
        ...c,
        end: Number.isFinite(c.end) && c.end > c.start ? c.end : c.start + 3,
      }));
      const zhParts = g.page ? splitZhSentences(g.page.textZh) : [];

      if (zhParts.length > 0 && zhParts.length === collapsed.length) {
        // Exact 1:1 line-by-line bilingual pairing (e.g., The Big Green Forest)
        collapsed.forEach((cap, idx) => {
          lines.push({
            start: cap.start,
            end: cap.end,
            en: cap.en,
            cn: zhParts[idx],
            pageNo: g.page?.pageNo || 0,
          });
        });
      } else if (g.page) {
        // Non-1:1 multi-sentence page: clean page-grouped bilingual block (zero mis-aligned Chinese, zero duplicate SFX!)
        lines.push({
          start: collapsed[0].start,
          end: collapsed[collapsed.length - 1].end,
          en: collapsed.map((c) => c.en).join(' '),
          cn: String(g.page.textZh || '').trim(),
          pageNo: g.page.pageNo || 0,
        });
      } else {
        collapsed.forEach((cap) => {
          lines.push({ start: cap.start, end: cap.end, en: cap.en, cn: '', pageNo: 0 });
        });
      }
    }
    return lines;
  }

  // Fallback for dub narration or the 4 books without granular anim captions
  return safePages
    .filter((p) => !p.isSilent && (p.textEn || p.textZh))
    .map((p) => {
      const start = track === 'anim' ? p.animStart : p.dubStart;
      const end = track === 'anim' ? p.animEnd : p.dubEnd;
      return {
        start: typeof start === 'number' && Number.isFinite(start) ? start : null,
        end: typeof end === 'number' && Number.isFinite(end) ? end : null,
        en: normalizeEnQuotes(p.textEn),
        cn: String(p.textZh || '').trim(),
        pageNo: p.pageNo || 0,
      };
    })
    .filter((x) => x.en || x.cn);
}
