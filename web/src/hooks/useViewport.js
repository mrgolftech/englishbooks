import { useEffect, useState } from 'react';

function readViewport() {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const height = typeof window !== 'undefined' ? window.innerHeight : 900;
  const shortSide = Math.min(width, height);
  const isPhone = width < 768 || shortSide < 540;
  const device = isPhone ? 'phone' : width < 1200 ? 'tablet' : 'desktop';
  const isLandscape = width > height;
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
  };
}

export function useViewport() {
  const [vp, setVp] = useState(readViewport);

  useEffect(() => {
    const onResize = () => setVp(readViewport());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  return vp;
}
