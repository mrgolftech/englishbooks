import { useEffect, useState } from 'react';

let cachedPrompt = null;
const listeners = new Set();

function notifyListeners() {
  for (const fn of listeners) fn(cachedPrompt);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    cachedPrompt = e;
    notifyListeners();
  });
  window.addEventListener('appinstalled', () => {
    cachedPrompt = null;
    notifyListeners();
  });
}

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function detectIos() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(cachedPrompt);
  const [isInstalled, setIsInstalled] = useState(detectStandalone);

  useEffect(() => {
    const onPrompt = (next) => setDeferredPrompt(next);
    const onInstalled = () => setIsInstalled(true);
    listeners.add(onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      listeners.delete(onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      cachedPrompt = null;
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    canPrompt: Boolean(deferredPrompt) && !isInstalled,
    isInstalled,
    isIos: detectIos(),
    isSecureContext: typeof window !== 'undefined' && Boolean(window.isSecureContext),
    promptInstall,
  };
}
