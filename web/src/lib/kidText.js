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
    .replace(/[._\s]*(?:Full[._\s]*)?(?:720p|1080p|480p|HDTV|WEB-?DL|x264|x265|AAC)[.\w-]*$/gi, '')
    .replace(/\b(S\d{1,2}E\d{1,3})\b/gi, (m) => m.toUpperCase())
    .replace(/([A-Za-z0-9])\.(?=[A-Za-z0-9]{2,})/g, '$1 ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function cleanBookTitle(title) {
  return String(title || '')
    .replace(/^CHild's\s+Play/i, "Child's Play")
    .replace(/^Reading\s+AtoZ-/i, 'RAZ ')
    .replace(/^I\s+Can\s+Read!-Level\s*(\d)-/i, 'ICR L$1 · ')
    .replace(/^Dr\.Seuss\s*[（(]苏斯博士[)）]/i, 'Dr. Seuss 苏斯博士')
    .replace(/^Fly\s+Guy\s+Fun\s+Readers\s*[（(]苍蝇小子[)）]/i, 'Fly Guy 苍蝇小子')
    .replace(/^Henry\s+and\s+Mudge\s*[（(]亨利与马奇[)）]/i, 'Henry & Mudge')
    .replace(/^Mercy\s+Watson\s*[（(]小猪梅西[)）]/i, 'Mercy Watson 小猪梅西')
    .replace(/—罗尔德·达尔系列$/g, '')
    .replace(/\s*\(2nd\s+edition\)/i, ' 二版')
    .replace(/\s*\(Second\s+Edition\)/i, ' 二版')
    .replace(/([A-Za-z'’])([\u4e00-\u9fa5])/g, '$1 $2')
    .replace(/([\u4e00-\u9fa5])(DD|GK|G1|G2|L\d)\b/g, '$1 $2')
    .replace(/\s*[（(](?:无字幕|有字幕|无字幕版|有字幕版|字幕版)[)）]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanChapterTitle(title) {
  return String(title || '')
    .replace(/^Magic\s+Tree\s+House\s*-\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}
