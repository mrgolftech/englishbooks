import { memo, useId } from 'react';
import { optimizeCdnImg } from '../../lib/cdnImg';
import '../../styles/kids/vinyl.css';

const KidsVinylDisc = memo(function KidsVinylDisc({ coverSrc, alt, playing, onClick }) {
  const uid = useId().replace(/:/g, '');
  const armMetalId = `ncmArmMetal-${uid}`;
  const pivotGradId = `ncmPivotGrad-${uid}`;
  const optCover = coverSrc ? optimizeCdnImg(coverSrc, 320, 82) : '';
  return (
    <div className="ncm-disc-col" onClick={onClick}>
      <div className="ncm-vinyl-stage">
        <div className="ncm-vinyl-wrap">
          <svg
            className={`ncm-arm-svg ${playing ? 'playing' : ''}`}
            viewBox="0 0 92 136"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={armMetalId} x1="68" y1="20" x2="24" y2="112" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#f5ece0" />
                <stop offset="48%" stopColor="#cbb59a" />
                <stop offset="100%" stopColor="#8c755d" />
              </linearGradient>
              <radialGradient id={pivotGradId} cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#fffdf9" />
                <stop offset="100%" stopColor="#dfd0bd" />
              </radialGradient>
            </defs>
            <circle cx="68" cy="20" r="16" fill="rgba(120,82,44,0.12)" />
            <circle cx="68" cy="20" r="14" fill={`url(#${pivotGradId})`} stroke="#d1bea5" strokeWidth="1.8" />
            <path
              d="M68 20 L54 82 L35 108"
              stroke="rgba(80,56,30,0.22)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="translate(2, 3)"
            />
            <path
              d="M68 20 L54 82 L35 108"
              stroke={`url(#${armMetalId})`}
              strokeWidth="5.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect
              x="22"
              y="100"
              width="15"
              height="22"
              rx="4.5"
              transform="rotate(34 29 111)"
              fill="#2b2725"
              stroke="#f3e6d6"
              strokeWidth="1.6"
            />
            <circle cx="27" cy="114" r="2.6" fill="#e56a2c" />
            <circle cx="68" cy="20" r="6" fill="#e56a2c" />
            <circle cx="66.5" cy="18.5" r="2" fill="#ffd9bc" />
          </svg>
          <div className="ncm-disc-ring">
            <div className={`ncm-disc ${playing ? 'playing' : ''}`}>
              <div className="ncm-disc-cover-wrap">
                {optCover && (
                  <img
                    src={optCover}
                    alt={alt || ''}
                    className="ncm-disc-cover"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                )}
                <span className="ncm-disc-hole" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
        <span className="ncm-deck-hint">♪ {playing ? '磨耳朵播放中' : '轻触唱片开始播放'}</span>
      </div>
    </div>
  );
});

export default KidsVinylDisc;
