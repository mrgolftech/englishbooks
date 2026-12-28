export function KidsBearAvatar({ size = 48 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true">
      <circle cx="28" cy="28" r="28" fill="url(#kb-bg)" />
      <circle cx="15" cy="17" r="7" fill="#d97736" />
      <circle cx="15" cy="17" r="3.6" fill="#ffd9b3" />
      <circle cx="41" cy="17" r="7" fill="#d97736" />
      <circle cx="41" cy="17" r="3.6" fill="#ffd9b3" />
      <circle cx="28" cy="30" r="16" fill="#e88a45" />
      <ellipse cx="28" cy="34.5" rx="7.5" ry="5.5" fill="#fff3e2" />
      <circle cx="22.5" cy="27.5" r="2.2" fill="#2d241e" />
      <circle cx="33.5" cy="27.5" r="2.2" fill="#2d241e" />
      <circle cx="23.2" cy="26.8" r="0.7" fill="#fff" />
      <circle cx="34.2" cy="26.8" r="0.7" fill="#fff" />
      <ellipse cx="18.5" cy="32" rx="2.6" ry="1.5" fill="#ff9e9e" opacity="0.7" />
      <ellipse cx="37.5" cy="32" rx="2.6" ry="1.5" fill="#ff9e9e" opacity="0.7" />
      <ellipse cx="28" cy="32.4" rx="2.6" ry="1.8" fill="#59351e" />
      <path d="M25.4 35.8c1.4 1.4 3.8 1.4 5.2 0" stroke="#59351e" strokeWidth="1.8" strokeLinecap="round" />
      <defs>
        <linearGradient id="kb-bg" x1="6" y1="4" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe7be" />
          <stop offset="1" stopColor="#ffd099" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function KidsRewardIcon({ kind, size = 22 }) {
  if (kind === 'star') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2.5l2.7 5.6 6.2.9-4.5 4.3 1.1 6.2L12 16.5l-5.5 3 1.1-6.2-4.5-4.3 6.2-.9L12 2.5z" fill="#ffb82e" stroke="#e08900" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M12 5.2l1.6 3.4 3.7.5-2.7 2.6.6 3.7L12 13.7" fill="#ffe07d" opacity="0.55" />
      </svg>
    );
  }
  if (kind === 'flower') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="6.5" r="3.6" fill="#ff7a8a" />
        <circle cx="17.2" cy="10.2" r="3.6" fill="#ff8f9c" />
        <circle cx="15.2" cy="16.3" r="3.6" fill="#ff7a8a" />
        <circle cx="8.8" cy="16.3" r="3.6" fill="#ff8f9c" />
        <circle cx="6.8" cy="10.2" r="3.6" fill="#ff7a8a" />
        <circle cx="12" cy="12" r="3.8" fill="#ffd452" stroke="#e59b12" strokeWidth="1.2" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 4.5h11l3.5 5-9 10.5-9-10.5 3.5-5z" fill="#4aa8ff" stroke="#1e75d6" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M7.5 5.5h9l2 3.6H5.5l2-3.6z" fill="#a8daff" opacity="0.7" />
    </svg>
  );
}

export function KidsRingProgress({ mins = 0, target = 30 }) {
  const pct = Math.min(1, Math.max(0, mins / target));
  const r = 34;
  const c = 2 * Math.PI * r;
  const dash = c * (1 - pct);
  return (
    <div className="kids-ring-wrap">
      <svg viewBox="0 0 84 84" className="kids-ring-svg" aria-hidden="true">
        <circle cx="42" cy="42" r={r} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="8" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke="#fff7dc"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dash}
          transform="rotate(-90 42 42)"
        />
      </svg>
      <div className="kids-ring-center">
        <strong>{mins}</strong>
        <span>/{target}m</span>
      </div>
    </div>
  );
}

export function KidsFlashcardArt({ dueCount = 0 }) {
  return (
    <div className="kids-flashcard-art" aria-hidden="true">
      <div className="kids-fc-back" />
      <div className="kids-fc-front">
        <span className="kids-fc-word">Aa</span>
        <span className="kids-fc-stars">★ ★ ★</span>
      </div>
      {dueCount > 0 && <span className="kids-fc-badge">{dueCount}</span>}
    </div>
  );
}

export function KidsShortcutArt({ kind }) {
  switch (kind) {
    case 'words':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="4" fill="#fff" opacity="0.95" />
          <path d="M8.5 14.5L12 7l3.5 7.5M9.7 12.2h4.6" stroke="#ea580c" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'dub':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="8.5" y="3.5" width="7" height="11" rx="3.5" fill="#fff" />
          <path d="M6 11.5a6 6 0 0012 0M12 17.5v3M9 20.5h6" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'listen':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 13a7 7 0 0114 0" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="3.5" y="12.5" width="4.2" height="6.8" rx="2.1" fill="#fff" />
          <rect x="16.3" y="12.5" width="4.2" height="6.8" rx="2.1" fill="#fff" />
        </svg>
      );
    case 'intensive':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="14" rx="4" fill="#fff" opacity="0.95" />
          <path d="M10 9.2l5.2 2.8-5.2 2.8V9.2z" fill="#16a34a" stroke="#16a34a" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'stats':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4.5" y="12" width="4" height="8" rx="2" fill="#fde68a" />
          <rect x="10" y="7.5" width="4" height="12.5" rx="2" fill="#fff" />
          <rect x="15.5" y="4.5" width="4" height="15.5" rx="2" fill="#ddd6fe" />
        </svg>
      );
    default:
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="11" r="6" fill="#fff" opacity="0.28" stroke="#fff" strokeWidth="2.4" />
          <path d="M15.8 15.8L20 20" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
  }
}

export function KidsTileIcon({ kind, size = 18 }) {
  if (kind === 'fav') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 20.4l-1.4-1.3C5.4 14.5 2 11.4 2 7.6 2 4.5 4.4 2.2 7.4 2.2c1.8 0 3.5.9 4.6 2.2 1.1-1.3 2.8-2.2 4.6-2.2 3 0 5.4 2.3 5.4 5.4 0 3.8-3.4 6.9-8.6 11.5L12 20.4z" fill="#ef476f" />
        <path d="M7.5 5.4a2.4 2.4 0 00-2.4 2.4" stroke="#ffd1dc" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'notebook') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M6 3.5h12a1.5 1.5 0 011.5 1.5v16l-7.5-4.2L4.5 21V5A1.5 1.5 0 016 3.5z" fill="#f59e0b" />
        <path d="M8.5 8h7M8.5 11.5h4.5" stroke="#fff7dc" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'review') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2.5l2.3 5.4 5.7 2.1-5.7 2.1L12 17.5l-2.3-5.4L4 10l5.7-2.1L12 2.5z" fill="#7c5ce7" />
        <circle cx="18.5" cy="18" r="2.2" fill="#c4b5fd" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" fill="#2b8ced" />
      <circle cx="12" cy="12" r="3.4" fill="#fff" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" stroke="#2b8ced" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
