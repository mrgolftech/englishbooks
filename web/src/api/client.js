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

export async function apiFetch(path, options = {}) {
  const token = options.token ?? getStoredToken();
  const headers = { ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(path, {
    method: options.method || 'GET',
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

  return data;
}
