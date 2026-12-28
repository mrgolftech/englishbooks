import { useEffect, useState } from 'react';
import { optimizeCdnImg } from '../lib/cdnImg';

export default function CourseImg({
  src,
  fallbackSrc = '',
  alt = '',
  className = '',
  loading = 'eager',
  cdnWidth = 480,
}) {
  const rawPrimary = src || fallbackSrc || '';
  const primary = cdnWidth ? optimizeCdnImg(rawPrimary, cdnWidth) : rawPrimary;
  const [currentSrc, setCurrentSrc] = useState(primary);
  const [stage, setStage] = useState(0); // 0: optimized primary, 1: raw primary, 2: fallback

  useEffect(() => {
    setCurrentSrc(primary);
    setStage(0);
  }, [primary]);

  if (!currentSrc) {
    return <div className={`course-img-placeholder ${className}`} aria-hidden="true" />;
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (stage === 0 && rawPrimary && rawPrimary !== currentSrc) {
          setStage(1);
          setCurrentSrc(rawPrimary);
        } else if (stage < 2 && fallbackSrc && fallbackSrc !== currentSrc) {
          setStage(2);
          setCurrentSrc(fallbackSrc);
        }
      }}
    />
  );
}
