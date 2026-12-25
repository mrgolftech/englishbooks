const UI_MODE_KEY = 'lr_ui_mode';
const UI_MODE_EVENT = 'lr-ui-mode-change';
const backHandlers = [];

export function isNativeApp() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.LittleReadNative) || /LittleReadAndroid/i.test(navigator.userAgent || '');
}

export function initNativeEnvironment() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (isNativeApp()) {
    document.documentElement.classList.add('is-native-app');
  }
  window.__littlereadHandleBack = () => {
    for (let i = backHandlers.length - 1; i >= 0; i -= 1) {
      try {
        if (backHandlers[i]() === true) return true;
      } catch {
        // ignore handler error
      }
    }
    return false;
  };
}

export function registerNativeBackHandler(fn) {
  if (typeof fn !== 'function') return () => {};
  backHandlers.push(fn);
  return () => {
    const idx = backHandlers.lastIndexOf(fn);
    if (idx >= 0) backHandlers.splice(idx, 1);
  };
}

export function syncNativeTheme(mode, isDark) {
  if (typeof window === 'undefined') return;
  const native = window.LittleReadNative;
  if (!native) return;
  try {
    if (typeof native.setThemeMode === 'function') {
      native.setThemeMode(String(mode || 'light'), Boolean(isDark));
    } else if (typeof native.setTheme === 'function') {
      native.setTheme(Boolean(isDark));
    }
  } catch {
    // ignore bridge error
  }
}

export function notifyNativeAppReady() {
  if (typeof window === 'undefined') return;
  try {
    window.LittleReadNative?.onAppReady?.();
  } catch {
    // ignore bridge error
  }
}

export function isDeviceOffline() {
  if (typeof window === 'undefined') return false;
  try {
    if (typeof window.LittleReadNative?.isOnline === 'function') {
      return !window.LittleReadNative.isOnline();
    }
  } catch {
    // fallback to navigator
  }
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function speakNative(text, rate = 1.0) {
  if (typeof window === 'undefined' || !text) return false;
  try {
    if (typeof window.LittleReadNative?.speak === 'function') {
      window.LittleReadNative.speak(String(text), Number(rate) || 1.0);
      return true;
    }
  } catch {
    // ignore bridge error
  }
  return false;
}

export function getKidsUiOverride() {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = localStorage.getItem(UI_MODE_KEY);
    if (raw === 'kids' || raw === 'standard' || raw === 'auto') return raw;
  } catch {
    // ignore storage error
  }
  return 'auto';
}

export function setKidsUiOverride(mode) {
  const next = mode === 'kids' || mode === 'standard' ? mode : 'auto';
  try {
    if (next === 'auto') localStorage.removeItem(UI_MODE_KEY);
    else localStorage.setItem(UI_MODE_KEY, next);
  } catch {
    // ignore storage error
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UI_MODE_EVENT, { detail: next }));
  }
  return next;
}

export function subscribeKidsUiOverride(cb) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => cb(getKidsUiOverride());
  window.addEventListener(UI_MODE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(UI_MODE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
