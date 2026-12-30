import { useEffect, useRef } from 'react';

/**
 * Throttled window focus + visibilitychange refresh hook (prevents double-fire request storms).
 */
export function useWindowRefresh(fn, minIntervalMs = 15_000) {
  const fnRef = useRef(fn);
  const lastRunRef = useRef(Date.now());
  fnRef.current = fn;

  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastRunRef.current < minIntervalMs) return;
      lastRunRef.current = now;
      fnRef.current?.();
    };
    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [minIntervalMs]);
}
