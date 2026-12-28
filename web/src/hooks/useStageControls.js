import { useCallback, useEffect, useRef, useState } from 'react';

export function useStageControls({ autoHide = true, delayMs = 3800, initialVisible = true } = {}) {
  const [controlsVisible, setControlsVisible] = useState(initialVisible);
  const [toastMsg, setToastMsg] = useState('');
  const hideTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const clearHide = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHide();
    if (!autoHide) return;
    hideTimerRef.current = setTimeout(() => setControlsVisible(false), delayMs);
  }, [autoHide, delayMs, clearHide]);

  const pokeControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  const toggleControls = useCallback(() => {
    setControlsVisible((v) => {
      const next = !v;
      if (next) scheduleHide();
      else clearHide();
      return next;
    });
  }, [scheduleHide, clearHide]);

  const showToast = useCallback((msg, ms = 1800) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), ms);
  }, []);

  useEffect(() => {
    if (autoHide && controlsVisible) scheduleHide();
    else clearHide();
    return clearHide;
  }, [autoHide, controlsVisible, scheduleHide, clearHide]);

  useEffect(
    () => () => {
      clearHide();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    [clearHide]
  );

  return {
    controlsVisible,
    setControlsVisible,
    pokeControls,
    toggleControls,
    toastMsg,
    showToast,
  };
}
