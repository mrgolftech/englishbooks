/**
 * Kid-friendly text cleaners for dictionary meanings, SEO titles, and highlighted sentences.
 */
export function cleanKidMeaning(raw) {
  let s = String(raw || '').trim();
  if (!s) return { pos: '', zh: '' };
  s = s
    .replace(/\r?\n+/g, '；')
    .replace(/【[^】]*】/g, '')
    .replace(/〈[^〉]*〉/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/([a-zA-Z]{1,4}\.)(?=[^\s])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();

  // Drop phrase gloss lines like "having a neighbor：有一个邻居" when a cleaner clause exists
  const parts = s
    .split(/[；;]/)
    .map((p) => p.trim())
    .filter((p) => p && !/^[a-zA-Z\s'-]{4,}[：:]/.test(p));

  const first = parts[0] || s.replace(/^[a-zA-Z\s'-]+[：:]\s*/, '').trim();
  const posMatch = first.match(/^([a-zA-Z]{1,4}\.)\s*(.*)$/);
  const pos = posMatch ? posMatch[1] : '';
  const zh = (posMatch ? posMatch[2] : first).replace(/^[，,；;\s]+/, '').trim();
  return { pos, zh: zh || s };
}

export function cleanLessonTitle(raw) {
  return String(raw || '')
    .replace(/\s*PINKFONG\s*Songs?\s*for\s*Children\s*/gi, '')
    .replace(/\s*Pinkfong!?\s*/gi, ' ')
    .replace(/\s*Super\s*Simple\s*Songs?\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
