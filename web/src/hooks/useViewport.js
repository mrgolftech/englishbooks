import { useEffect, useState } from 'react';
import { getKidsUiOverride, isNativeApp, subscribeKidsUiOverride } from '../lib/native';

function readViewport() {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const height = typeof window !== 'undefined' ? window.innerHeight : 900;
  const shortSide = Math.min(width, height);
  const isPhone = width < 768 || shortSide < 540;
  const device = isPhone ? 'phone' : width < 1200 ? 'tablet' : 'desktop';
  const isLandscape = width > height;
  const nativeApp = isNativeApp();
  const uiOverride = getKidsUiOverride();
  const autoKidsLandscape = nativeApp || (isLandscape && (isPhone || device === 'tablet' || (shortSide <= 860 && width <= 1280)));
  const isKidsLandscape =
    uiOverride === 'kids' ? true : uiOverride === 'standard' ? false : autoKidsLandscape;

  return {
    width,
    height,
    shortSide,
    device,
    isPhone,
    isTablet: device === 'tablet',
    isDesktop: device === 'desktop',
    isLandscape,
    isPhoneLandscape: isPhone && isLandscape,
    isNativeApp: nativeApp,
    uiOverride,
    isKidsLandscape,
  };
}

export function useViewport() {
  const [vp, setVp] = useState(readViewport);

  useEffect(() => {
    const onResize = () => setVp(readViewport());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    const unsub = subscribeKidsUiOverride(onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      unsub();
    };
  }, []);

  return vp;
}
