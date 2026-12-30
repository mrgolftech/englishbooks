import { useEffect, useState } from 'react';
import { isNativeApp } from '../lib/native';

function readViewport() {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const height = typeof window !== 'undefined' ? window.innerHeight : 900;
  const shortSide = Math.min(width, height);
  const isPortrait = height > width;
  const isPhone = width < 768 || shortSide < 540;
  const isPad = !isPhone && width < 1360;
  const isDesktop = width >= 1360;
  const nativeApp = isNativeApp();

  return {
    width,
    height,
    shortSide,
    isPortrait,
    isLandscape: !isPortrait,
    isPhone,
    isPad,
    isTablet: isPad,
    isDesktop,
    isNativeApp: nativeApp,
  };
}

export function useViewport() {
  const [vp, setVp] = useState(readViewport);

  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setVp((prev) => {
          const next = readViewport();
          return prev.width === next.width && prev.height === next.height ? prev : next;
        });
      });
    };
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return vp;
}
