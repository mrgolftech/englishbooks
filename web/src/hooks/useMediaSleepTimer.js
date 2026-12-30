import { useCallback, useEffect, useState } from 'react';

const SLEEP_OPTIONS = [0, 10, 20, 30, 60];

export function fmtCountdown(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function useMediaSleepTimer(mediaRef, onExpire, showToast) {
  const [sleepMins, setSleepMins] = useState(0);
  const [sleepRemainSec, setSleepRemainSec] = useState(0);

  useEffect(() => {
    if (sleepMins <= 0) {
      setSleepRemainSec(0);
      return undefined;
    }
    setSleepRemainSec(sleepMins * 60);
    const id = setInterval(() => {
      setSleepRemainSec((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          mediaRef.current?.pause();
          onExpire?.();
          setSleepMins(0);
          showToast?.('定时时间到，已自动暂停');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [sleepMins, mediaRef, onExpire, showToast]);

  const cycleSleep = useCallback(() => {
    setSleepMins((cur) => {
      const next = SLEEP_OPTIONS[(SLEEP_OPTIONS.indexOf(cur) + 1) % SLEEP_OPTIONS.length];
      showToast?.(next ? `定时 ${next} 分钟后暂停` : '已关闭定时');
      return next;
    });
  }, [showToast]);

  return { sleepMins, sleepRemainSec, cycleSleep };
}
