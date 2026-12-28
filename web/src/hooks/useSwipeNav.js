import { useCallback, useRef } from 'react';

const IGNORE_SELECTOR = 'input, textarea, select, [data-no-swipe="true"], .kids-modal-mask';

/**
 * Lightweight horizontal touch-swipe hook for landscape learning cards.
 * Swipe left -> onNext, swipe right -> onPrev.
 */
export function useSwipeNav({ onPrev, onNext, threshold = 48 } = {}) {
  const startRef = useRef(null);

  const onTouchStart = useCallback((e) => {
    const t = e.touches?.[0];
    if (!t) return;
    if (e.target?.closest?.(IGNORE_SELECTOR)) {
      startRef.current = null;
      return;
    }
    startRef.current = { x: t.clientX, y: t.clientY };
  }, []);

  const onTouchEnd = useCallback(
    (e) => {
      const start = startRef.current;
      startRef.current = null;
      const t = e.changedTouches?.[0];
      if (!start || !t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) < threshold || Math.abs(dy) > Math.abs(dx) * 0.85) return;
      if (dx > 0) onPrev?.();
      else onNext?.();
    },
    [onPrev, onNext, threshold]
  );

  return { onTouchStart, onTouchEnd };
}
