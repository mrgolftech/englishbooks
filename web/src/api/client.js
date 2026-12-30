const TOKEN_KEY = 'eb_auth_token';
const DEVICE_KEY = 'eb_device_id';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getOrCreateDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return `web_${Date.now().toString(36)}`;
  }
}

export function detectDeviceType() {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'phone';
  if (w < 1200) return 'tablet';
  return 'desktop';
}

export function detectDeviceName() {
  if (typeof navigator === 'undefined') return 'Web 浏览器';
  const ua = navigator.userAgent || '';
  if (/iPad/i.test(ua)) return 'iPad 浏览器';
  if (/iPhone/i.test(ua)) return 'iPhone 浏览器';
  if (/Android/i.test(ua)) return window.innerWidth >= 768 ? 'Android 平板' : 'Android 手机';
  if (/Edg/i.test(ua)) return 'Edge 浏览器';
  if (/Chrome/i.test(ua)) return 'Chrome 浏览器';
  if (/Safari/i.test(ua)) return 'Safari 浏览器';
  return 'Web 浏览器';
}

const MEDIA_CACHE_VERSION = '20261222';
const MEDIA_BASE_URL = String(import.meta.env.VITE_MEDIA_BASE_URL || '').replace(/\/+$/, '');

export function mediaUrl(relPath) {
  if (!relPath) return '';
  const clean = String(relPath).replace(/^\/+/, '');
  const prefix = MEDIA_BASE_URL ? `${MEDIA_BASE_URL}/` : '/media/';
  return `${prefix}${clean.split('/').map(encodeURIComponent).join('/')}?v=${MEDIA_CACHE_VERSION}`;
}

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const GET_CACHE = new Map();
const IN_FLIGHT = new Map();
const MAX_CACHE_ENTRIES = 120;

function resolveCacheTtl(path) {
  if (path.startsWith('/api/auth/') || path.startsWith('/api/admin/')) return 0;
  if (path.startsWith('/api/dict/')) return 600_000;
  if (path.startsWith('/api/courses/overview') || path.startsWith('/api/user/stats') || path.startsWith('/api/user/recent')) return 15_000;
  if (path.startsWith('/api/user/')) return 30_000;
  if (path.startsWith('/api/courses/') || path.startsWith('/api/books') || path.startsWith('/api/series')) return 120_000;
  return 0;
}

export function clearApiCache(prefix = '') {
  if (!prefix) {
    GET_CACHE.clear();
    return;
  }
  for (const k of GET_CACHE.keys()) {
    if (k.startsWith(prefix)) GET_CACHE.delete(k);
  }
}

function invalidateForMutation(path) {
  if (path.startsWith('/api/user/course-progress') || path.startsWith('/api/user/course-exam')) {
    clearApiCache('/api/courses/overview');
    clearApiCache('/api/courses/collections');
    clearApiCache('/api/courses/books/');
    clearApiCache('/api/courses/lessons/');
    clearApiCache('/api/user/stats');
    return;
  }
  if (path.startsWith('/api/user/progress')) {
    clearApiCache('/api/courses/overview');
    clearApiCache('/api/series');
    clearApiCache('/api/books');
    clearApiCache('/api/user/stats');
    clearApiCache('/api/user/recent');
    return;
  }
  if (path.startsWith('/api/user/favorites') || path.startsWith('/api/user/course-favorites')) {
    clearApiCache('/api/user/favorites');
    clearApiCache('/api/books');
    clearApiCache('/api/courses/collections');
    clearApiCache('/api/courses/books/');
    return;
  }
  if (path.startsWith('/api/user/notebooks') || path.startsWith('/api/user/review')) {
    clearApiCache('/api/user/notebooks');
    clearApiCache('/api/user/review');
    clearApiCache('/api/user/stats');
    clearApiCache('/api/dict/');
    return;
  }
  clearApiCache();
}

export async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const token = options.token ?? getStoredToken();
  const ttl = method === 'GET' && !options.noCache ? (options.cacheTtl ?? resolveCacheTtl(path)) : 0;
  const cacheKey = `${path}::${token ? token.slice(-12) : ''}`;

  if (ttl > 0 && !options.forceRefresh) {
    const hit = GET_CACHE.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) return hit.data;
    const inflight = IN_FLIGHT.get(cacheKey);
    if (inflight) return inflight;
  }

  const headers = { ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const run = (async () => {
    const res = await fetch(path, {
      method,
      headers,
      body:
        options.body !== undefined && !(options.body instanceof FormData)
          ? JSON.stringify(options.body)
          : options.body,
    });

    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      const code = data?.error?.code || 'HTTP_ERROR';
      const message = data?.error?.message || `请求失败 (${res.status})`;
      if (res.status === 401 && !options.skipAuthRedirect && unauthorizedHandler) {
        unauthorizedHandler();
      }
      throw new ApiError(res.status, code, message);
    }

    if (ttl > 0) {
      GET_CACHE.delete(cacheKey);
      GET_CACHE.set(cacheKey, { data, expiresAt: Date.now() + ttl });
      if (GET_CACHE.size > MAX_CACHE_ENTRIES) {
        const oldest = GET_CACHE.keys().next().value;
        if (oldest !== undefined) GET_CACHE.delete(oldest);
      }
    } else if (method !== 'GET') {
      invalidateForMutation(path);
    }

    return data;
  })();

  if (ttl > 0) {
    IN_FLIGHT.set(cacheKey, run);
    run.finally(() => IN_FLIGHT.delete(cacheKey)).catch(() => {});
  }
  return run;
}

export function prefetchApi(path) {
  if (!getStoredToken() || !path) return;
  apiFetch(path).catch(() => {});
}
