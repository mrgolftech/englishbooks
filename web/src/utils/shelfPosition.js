const STORAGE_KEY = 'eb_shelf_return_v1';

export function saveShelfPosition({ pathname = '/', search = '', scrollY = 0, seriesScrollLeft = 0, bookId = '' }) {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pathname,
        search: search || '',
        scrollY: Math.max(0, Math.round(scrollY || 0)),
        seriesScrollLeft: Math.max(0, Math.round(seriesScrollLeft || 0)),
        bookId: bookId || '',
        pending: true,
        ts: Date.now(),
      })
    );
  } catch {
    // ignore storage quota/privacy errors
  }
}

export function getSavedShelfBackUrl() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return '/';
    const data = JSON.parse(raw);
    if (!data?.pathname) return '/';
    return `${data.pathname}${data.search || ''}`;
  } catch {
    return '/';
  }
}

export function markShelfPendingRestore() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, pending: true }));
  } catch {
    // ignore storage errors
  }
}

export function consumeShelfPosition(pathname, search = '') {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.pending) return null;
    if (data.pathname !== pathname) return null;
    if ((data.search || '') !== (search || '')) return null;
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, pending: false }));
    return data;
  } catch {
    return null;
  }
}
