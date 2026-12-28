import { KidsBearAvatar } from './KidsHomeArt';

export const KID_AVATARS = [
  { id: 'bear', name: '暖暖熊' },
  { id: 'bunny', name: '棉花兔' },
  { id: 'fox', name: '橘子狐' },
  { id: 'panda', name: '团子熊猫' },
  { id: 'cat', name: '布丁猫' },
];

export const DAILY_GOAL_OPTIONS = [15, 20, 30, 45];

export function getSavedKidAvatar() {
  try {
    const v = localStorage.getItem('lr_kid_avatar');
    return KID_AVATARS.some((a) => a.id === v) ? v : 'bear';
  } catch {
    return 'bear';
  }
}

export function saveKidAvatar(id) {
  try {
    localStorage.setItem('lr_kid_avatar', id);
  } catch {
    // ignore storage errors
  }
}

export function getSavedDailyGoal() {
  try {
    const n = Number(localStorage.getItem('lr_daily_goal_mins'));
    return DAILY_GOAL_OPTIONS.includes(n) ? n : 30;
  } catch {
    return 30;
  }
}

export function saveDailyGoal(mins) {
  try {
    localStorage.setItem('lr_daily_goal_mins', String(mins));
  } catch {
    // ignore storage errors
  }
}

export function KidAnimalAvatar({ id = 'bear', size = 48 }) {
  if (id === 'bunny') {
    return (
      <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="28" fill="#ffd2e5" />
        <ellipse cx="21" cy="15" rx="4.6" ry="11" transform="rotate(-10 21 15)" fill="#fff" stroke="#f0b6cf" strokeWidth="1.2" />
        <ellipse cx="21" cy="15.5" rx="2.4" ry="7.2" transform="rotate(-10 21 15.5)" fill="#ff9cc2" />
        <ellipse cx="35" cy="15" rx="4.6" ry="11" transform="rotate(10 35 15)" fill="#fff" stroke="#f0b6cf" strokeWidth="1.2" />
        <ellipse cx="35" cy="15.5" rx="2.4" ry="7.2" transform="rotate(10 35 15.5)" fill="#ff9cc2" />
        <circle cx="28" cy="33" r="14.5" fill="#fff" stroke="#f0b6cf" strokeWidth="1.2" />
        <circle cx="23" cy="31.5" r="2.2" fill="#2d241e" />
        <circle cx="33" cy="31.5" r="2.2" fill="#2d241e" />
        <ellipse cx="19" cy="35" rx="2.6" ry="1.5" fill="#ff8fab" opacity="0.8" />
        <ellipse cx="37" cy="35" rx="2.6" ry="1.5" fill="#ff8fab" opacity="0.8" />
        <path d="M26.5 34.5h3l-1.5 1.8-1.5-1.8z" fill="#ec4899" />
        <path d="M25.5 38c1.3 1.2 3.7 1.2 5 0" stroke="#7c4a5c" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'fox') {
    return (
      <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="28" fill="#ffedd5" />
        <path d="M13 13l11 7-9 9-2-16z" fill="#ea580c" />
        <path d="M43 13l-11 7 9 9 2-16z" fill="#ea580c" />
        <path d="M15.5 16.5l5.5 3.6-4.5 4.4-1-8z" fill="#fed7aa" />
        <path d="M40.5 16.5l-5.5 3.6 4.5 4.4 1-8z" fill="#fed7aa" />
        <ellipse cx="28" cy="32" rx="16" ry="14" fill="#f97316" />
        <path d="M14 33c4-1.5 9 1.5 14 7 5-5.5 10-8.5 14-7-1 8-7 13-14 13s-13-5-14-13z" fill="#fff7ed" />
        <circle cx="22.5" cy="30" r="2.1" fill="#2d241e" />
        <circle cx="33.5" cy="30" r="2.1" fill="#2d241e" />
        <ellipse cx="28" cy="35" rx="2.5" ry="1.8" fill="#431407" />
        <path d="M25.5 38.2c1.4 1.3 3.6 1.3 5 0" stroke="#7c2d12" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'panda') {
    return (
      <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="28" fill="#dcfce7" />
        <circle cx="15.5" cy="17.5" r="6.5" fill="#262626" />
        <circle cx="40.5" cy="17.5" r="6.5" fill="#262626" />
        <circle cx="28" cy="31" r="15.5" fill="#fff" />
        <ellipse cx="21.5" cy="30" rx="4.4" ry="5.2" transform="rotate(-14 21.5 30)" fill="#262626" />
        <ellipse cx="34.5" cy="30" rx="4.4" ry="5.2" transform="rotate(14 34.5 30)" fill="#262626" />
        <circle cx="22.2" cy="29.4" r="1.4" fill="#fff" />
        <circle cx="33.8" cy="29.4" r="1.4" fill="#fff" />
        <ellipse cx="28" cy="34.5" rx="2.6" ry="1.7" fill="#262626" />
        <path d="M25.2 38c1.5 1.4 4.1 1.4 5.6 0" stroke="#262626" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'cat') {
    return (
      <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="28" fill="#fef3c7" />
        <path d="M14 14l9 6-8 8-1-14z" fill="#f59e0b" />
        <path d="M42 14l-9 6 8 8 1-14z" fill="#f59e0b" />
        <circle cx="28" cy="32" r="15" fill="#fbbf24" />
        <path d="M26 17.5h4M25 21h6" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
        <circle cx="22.5" cy="30.5" r="2.1" fill="#2d241e" />
        <circle cx="33.5" cy="30.5" r="2.1" fill="#2d241e" />
        <ellipse cx="28" cy="34.2" rx="2.2" ry="1.5" fill="#f43f5e" />
        <path d="M25.2 37.3c1.3 1.2 4.3 1.2 5.6 0M13 33h5M13.5 36.2h4.5M38 33h5M38 36.2h4.5" stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return <KidsBearAvatar size={size} />;
}
