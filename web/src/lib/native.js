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

let activeOrientation = 'landscape';

export function getCurrentNativeOrientation() {
  return activeOrientation;
}

export function setNativeOrientation(mode) {
  if (typeof window === 'undefined') return false;
  const target = mode === 'portrait' ? 'portrait' : 'landscape';
  activeOrientation = target;
  const native = window.LittleReadNative;
  if (typeof native?.setOrientation === 'function') {
    try {
      native.setOrientation(target);
      return true;
    } catch {
      // fallback to web API
    }
  }
  try {
    const orient = window.screen?.orientation;
    if (typeof orient?.lock === 'function') {
      const p = orient.lock(target);
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    }
  } catch {
    // ignore unsupported orientation lock
  }
  return false;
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
