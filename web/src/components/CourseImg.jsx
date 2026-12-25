import { useEffect, useState } from 'react';

export default function CourseImg({
  src,
  fallbackSrc = '',
  alt = '',
  className = '',
  loading = 'lazy',
}) {
  const [currentSrc, setCurrentSrc] = useState(src || fallbackSrc || '');
  const [triedFallback, setTriedFallback] = useState(false);

  useEffect(() => {
    setCurrentSrc(src || fallbackSrc || '');
    setTriedFallback(false);
  }, [src, fallbackSrc]);

  if (!currentSrc) {
    return <div className={`course-img-placeholder ${className}`} aria-hidden="true" />;
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      className={className}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!triedFallback && fallbackSrc && currentSrc !== fallbackSrc) {
          setTriedFallback(true);
          setCurrentSrc(fallbackSrc);
        }
      }}
    />
  );
}
