// White-listed CDN hosts verified to support Aliyun OSS image processing (?x-oss-process=...)
// Shrinks 500-730KB PNG/JPEG covers to ~15-35KB WebP on the fly (90%+ smaller).
const OSS_WEBP_HOSTS = new Set([
  'res.iiiview.net',
  'cdnws.51tyty.com',
  'cospc.51tyty.com',
  'cdnws.lingshi.com',
]);

export function optimizeCdnImg(url, width = 480, quality = 82) {
  if (!url || typeof url !== 'string') return url || '';
  if (!url.startsWith('http://') && !url.startsWith('https://')) return url;
  if (url.includes('?') || /\.(svg|gif|webp)(\?|$)/i.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (!OSS_WEBP_HOSTS.has(parsed.hostname)) return url;
    return `${url}?x-oss-process=image/resize,w_${width},m_lfit/format,webp/quality,q_${quality}`;
  } catch {
    return url;
  }
}
