export function KidsStageIcon({ kind, size = 18 }) {
  switch (kind) {
    case 'read':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 6.5A2.5 2.5 0 016 4h5v15.5H6a2.5 2.5 0 00-2.5 1.5V6.5z" fill="#f58644" />
          <path d="M20.5 6.5A2.5 2.5 0 0018 4h-5v15.5h5a2.5 2.5 0 012.5 1.5V6.5z" fill="#ffd2ad" />
          <path d="M6.5 8.5h2.8M14.7 8.5h2.8M6.5 12h2.8" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'read-light':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3.5 6.5A2.5 2.5 0 016 4h5v15.5H6a2.5 2.5 0 00-2.5 1.5V6.5z" fill="#fff" />
          <path d="M20.5 6.5A2.5 2.5 0 0018 4h-5v15.5h5a2.5 2.5 0 012.5 1.5V6.5z" fill="rgba(255,255,255,0.72)" />
          <path d="M6.5 8.5h2.8M14.7 8.5h2.8M6.5 12h2.8" stroke="#e56a2c" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'video-light':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="4" fill="#fff" />
          <path d="M10 9.2l5.2 2.8-5.2 2.8V9.2z" fill="#e56a2c" />
        </svg>
      );
    case 'words':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="#fb923c" />
          <path d="M8.4 15L12 7.5 15.6 15M9.6 12.6h4.8" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'words-light':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="#fff" />
          <path d="M8.4 15L12 7.5 15.6 15M9.6 12.6h4.8" stroke="#e56a2c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'exam':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#22c55e" />
          <path d="M8.3 12.3l2.4 2.4 5-5.2" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'dub':
    case 'mic':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="8.5" y="3.5" width="7" height="11" rx="3.5" fill="#f43f5e" />
          <path d="M5.8 11.2a6.2 6.2 0 0012.4 0M12 17.5v3M9 20.5h6" stroke="#f43f5e" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'study':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3l8.5 4.5L12 12 3.5 7.5 12 3z" fill="#8b5cf6" />
          <path d="M6.5 10.5v4.5c0 1.8 2.5 3.3 5.5 3.3s5.5-1.5 5.5-3.3v-4.5L12 13.5l-5.5-3z" fill="#c4b5fd" />
        </svg>
      );
    case 'video':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="4" fill="#10b981" />
          <path d="M10 9.2l5.2 2.8-5.2 2.8V9.2z" fill="#fff" />
        </svg>
      );
    case 'fav':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 20.2l-1.4-1.3C5.4 14.4 2.2 11.4 2.2 7.8 2.2 4.8 4.5 2.5 7.5 2.5c1.7 0 3.4.8 4.5 2.1 1.1-1.3 2.8-2.1 4.5-2.1 3 0 5.3 2.3 5.3 5.3 0 3.6-3.2 6.6-8.4 11.1L12 20.2z" fill="#fb7185" />
        </svg>
      );
    case 'tap':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="11" cy="7.5" r="4.5" fill="#fed7aa" />
          <path d="M11 6v8.5M11 10.5c1.2-.8 2.8-.5 3.3.8.9-.6 2.2-.2 2.6.9.8-.3 1.9.3 1.9 1.6v2.2c0 2.8-2.1 4.5-5 4.5h-1.8c-2.2 0-3.7-1.1-4.6-2.9l-1.8-3.4c-.5-.9.1-2 1.1-2.2.8-.2 1.6.2 2.1.9L9.8 14V6a1.2 1.2 0 112.4 0z" fill="#e56a2c" />
        </svg>
      );
    case 'toc':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="4.5" width="4" height="4" rx="1.4" fill="#e56a2c" />
          <rect x="9.5" y="5.3" width="11" height="2.4" rx="1.2" fill="#f5a26c" />
          <rect x="3.5" y="10.2" width="4" height="4" rx="1.4" fill="#f59e0b" />
          <rect x="9.5" y="11" width="11" height="2.4" rx="1.2" fill="#f5a26c" />
          <rect x="3.5" y="15.9" width="4" height="4" rx="1.4" fill="#38bdf8" />
          <rect x="9.5" y="16.7" width="8.5" height="2.4" rx="1.2" fill="#f5a26c" />
        </svg>
      );
    case 'settings':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" fill="#60a5fa" />
          <circle cx="12" cy="12" r="3" fill="#fff" />
          <path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.8 1.8M17 17l1.8 1.8M18.8 5.2L17 7M7 17l-1.8 1.8" stroke="#3b82f6" strokeWidth="2.3" strokeLinecap="round" />
        </svg>
      );
    case 'audio':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 13a7 7 0 0114 0" stroke="#0284c7" strokeWidth="2.3" strokeLinecap="round" />
          <rect x="3.5" y="12.5" width="4.4" height="6.8" rx="2.2" fill="#38bdf8" />
          <rect x="16.1" y="12.5" width="4.4" height="6.8" rx="2.2" fill="#38bdf8" />
        </svg>
      );
    case 'music':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 17.5V7l10-2v10.5" stroke="#e56a2c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="6.8" cy="17.8" r="2.6" fill="#f58644" />
          <circle cx="16.8" cy="15.8" r="2.6" fill="#f58644" />
        </svg>
      );
    case 'queue':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 7h11M4 12h9M4 17h7" stroke="#e56a2c" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M15.5 12.5l5 3-5 3v-6z" fill="#e56a2c" />
        </svg>
      );
    case 'clock':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="#fde68a" stroke="#d97706" strokeWidth="1.8" />
          <path d="M12 7.5v4.8l3.2 1.8" stroke="#b45309" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bilingual':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="15" rx="4" fill="#fff0e3" stroke="#e56a2c" strokeWidth="1.8" />
          <path d="M6.8 14.8L9 9.2l2.2 5.6M7.5 13.2h3M13.5 9.5h4.2M15.6 8.3v6.8M13.8 11.4h3.6v2.1h-3.6z" stroke="#c24f16" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'lock':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M8 10V7.5a4 4 0 018 0V10" stroke="#b67640" strokeWidth="2.1" strokeLinecap="round" />
          <rect x="5" y="10" width="14" height="10.5" rx="3.2" fill="#fde3c4" stroke="#d4823c" strokeWidth="1.6" />
          <circle cx="12" cy="15" r="1.5" fill="#9a4a12" />
        </svg>
      );
    case 'gear-warm':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" fill="#60a5fa" />
          <circle cx="12" cy="12" r="3" fill="#fff" />
          <path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.8 1.8M17 17l1.8 1.8M18.8 5.2L17 7M7 17l-1.8 1.8" stroke="#3b82f6" strokeWidth="2.3" strokeLinecap="round" />
        </svg>
      );
    case 'journal':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="#fde3c4" stroke="#e56a2c" strokeWidth="1.6" />
          <rect x="7" y="12.5" width="2.5" height="4.5" rx="1" fill="#f59e0b" />
          <rect x="10.8" y="9.5" width="2.5" height="7.5" rx="1" fill="#e56a2c" />
          <rect x="14.6" y="7" width="2.5" height="10" rx="1" fill="#10b981" />
        </svg>
      );
    case 'shield':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 2.8l7.5 3.2v5.4c0 4.6-3.1 8.4-7.5 9.8-4.4-1.4-7.5-5.2-7.5-9.8V6L12 2.8z" fill="#fde3c4" stroke="#e56a2c" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M9 12.2l2.1 2.1 4.2-4.4" stroke="#c24f16" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'devices':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2.5" y="5" width="14" height="10.5" rx="2.5" fill="#fde3c4" stroke="#d97736" strokeWidth="1.7" />
          <path d="M6.5 18.5h6" stroke="#d97736" strokeWidth="1.9" strokeLinecap="round" />
          <rect x="14.5" y="9" width="7" height="11" rx="2" fill="#fff" stroke="#e56a2c" strokeWidth="1.7" />
          <circle cx="18" cy="17.8" r="0.9" fill="#e56a2c" />
        </svg>
      );
    case 'kid-card':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#ffd9b3" stroke="#e56a2c" strokeWidth="1.6" />
          <circle cx="9.2" cy="10.8" r="1.2" fill="#59351e" />
          <circle cx="14.8" cy="10.8" r="1.2" fill="#59351e" />
          <path d="M9.2 14.3c1.2 1.3 4.4 1.3 5.6 0" stroke="#c24f16" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'kpi-book':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="6" fill="#e56a2c" />
          <path d="M5.8 7.8c0-.9.7-1.5 1.6-1.5h3.8v10.8H7.4c-.9 0-1.6.4-1.6 1V7.8z" fill="#fff" />
          <path d="M18.2 7.8c0-.9-.7-1.5-1.6-1.5h-3.8v10.8h3.8c.9 0 1.6.4 1.6 1V7.8z" fill="#ffe1c6" />
          <path d="M12 6.3v11.6" stroke="#c85319" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'kpi-video':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="6" fill="#10b981" />
          <path d="M9.5 8.3l6.5 3.7-6.5 3.7V8.3z" fill="#fff" />
        </svg>
      );
    case 'kpi-clock':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="6" fill="#0ea5e9" />
          <circle cx="12" cy="12" r="5.5" stroke="#fff" strokeWidth="2" />
          <path d="M12 9.2V12l2.2 1.3" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'kpi-vocab':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="6" fill="#8b5cf6" />
          <path d="M8.5 16L12 8l3.5 8M9.8 13.5h4.4" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'badge-sprout':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="13" fill="#dcfce7" />
          <path d="M14 21v-7.5M14 14.5c0-4-3.5-6.5-7-6 0 3.8 2.8 6.5 7 6zM14 13.5c0-4 3.5-6.5 7-6 0 3.8-2.8 6.5-7 6z" fill="#22c55e" stroke="#15803d" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'badge-flame':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="13" fill="#ffedd5" />
          <path d="M14.5 6.5c2.5 3.2 5 5.6 5 9.2a5.5 5.5 0 01-11 0c0-2.4 1.2-4.6 2.8-6.2.1 1.6 1 2.5 1.8 2.5-.2-2 .4-4 1.4-5.5z" fill="#f97316" stroke="#c2410c" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M14 14.5c1.2 1.2 2 2.4 2 3.8a2 2 0 11-4 0c0-1.4.8-2.6 2-3.8z" fill="#fde047" />
        </svg>
      );
    case 'badge-gem':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="13" fill="#e0f2fe" />
          <path d="M9.2 9h9.6l3 4.4L14 21.5 6.2 13.4 9.2 9z" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M9.8 9.8h8.4l1.8 3.2H8l1.8-3.2z" fill="#bae6fd" />
        </svg>
      );
    case 'badge-trophy':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="13" fill="#fef3c7" />
          <path d="M9.5 8h9v4.5a4.5 4.5 0 01-9 0V8z" fill="#fbbf24" stroke="#d97706" strokeWidth="1.5" />
          <path d="M9.5 9.5H7.2a1.8 1.8 0 000 3.6h2.3M18.5 9.5h2.3a1.8 1.8 0 010 3.6h-2.3M14 17v3M10.8 20h6.4" stroke="#d97706" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'fullscreen':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 9V5.5A1.5 1.5 0 015.5 4H9M15 4h3.5A1.5 1.5 0 0120 5.5V9M20 15v3.5a1.5 1.5 0 01-1.5 1.5H15M9 20H5.5A1.5 1.5 0 014 18.5V15" stroke="#c24f16" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'fullscreen-exit':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 4v3.5A1.5 1.5 0 017.5 9H4M20 9h-3.5A1.5 1.5 0 0115 7.5V4M15 20v-3.5a1.5 1.5 0 011.5-1.5H20M4 15h3.5A1.5 1.5 0 019 16.5V20" stroke="#c24f16" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'rotate':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="7" y="3.5" width="10" height="17" rx="2.5" fill="#fff2e6" stroke="#e56a2c" strokeWidth="1.9" />
          <path d="M10.5 17.3h3" stroke="#e56a2c" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M3.2 10.5A9 9 0 019 3.8M20.8 13.5A9 9 0 0115 20.2" stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M2.2 8.2l1 2.5 2.4-.9M21.8 15.8l-1-2.5-2.4.9" stroke="#f59e0b" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return null;
  }
}
