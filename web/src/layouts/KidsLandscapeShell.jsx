import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon } from '../components/Icons';
import { KidAnimalAvatar, getSavedKidAvatar } from '../components/kids/KidsAvatars';
import { KidsStageIcon } from '../components/kids/KidsStageIcons';
import { useAuth } from '../context/AuthContext';
import { useViewport } from '../hooks/useViewport';
import { setNativeOrientation } from '../lib/native';

const SUBPAGE_TITLES = {
  '/favorites': '我的收藏',
  '/notebooks': '生词本',
  '/review': '单词复习',
  '/stats': '成长手帐',
  '/settings': '宝贝与家长',
  '/admin': '管理后台',
};

function isFullBleedKidsRoute(pathname) {
  return pathname === '/courses' || pathname.startsWith('/courses/');
}

function isRotatableReaderRoute(pathname) {
  return pathname.startsWith('/read/') || /^\/courses\/[^/]+\/lessons\//.test(pathname);
}

export default function KidsLandscapeShell() {
  const { user, evictionNotice, dismissEvictionNotice } = useAuth();
  const { isPortrait, width, isNativeApp } = useViewport();
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const fullBleed = isFullBleedKidsRoute(location.pathname);
  const allowPortrait = isRotatableReaderRoute(location.pathname);
  const title = SUBPAGE_TITLES[location.pathname] || '趣听绘本';
  const showPortraitHint = !isNativeApp && !allowPortrait && isPortrait && width < 700 && !portraitDismissed;

  useEffect(() => {
    if (!allowPortrait) {
      setNativeOrientation('landscape');
    }
  }, [allowPortrait]);

  const portraitBanner = showPortraitHint ? (
    <div className="kids-portrait-gate" role="dialog" aria-label="横屏体验提示">
      <div className="kids-portrait-brand">
        <img src="/logo-mark.svg" alt="趣听绘本" width={36} height={36} />
        <span>趣听绘本</span>
      </div>
      <div className="kids-portrait-card">
        <div className="kids-portrait-hero-row">
          <KidAnimalAvatar id={getSavedKidAvatar()} size={56} />
          <div className="kids-portrait-art" aria-hidden="true">
            <svg width="46" height="46" viewBox="0 0 56 56" fill="none">
              <rect x="11" y="16" width="34" height="24" rx="6" fill="#fff" stroke="#e56a2c" strokeWidth="3" />
              <circle cx="40" cy="28" r="2" fill="#e56a2c" />
              <path d="M18 11c5-4 13-4 18 0" stroke="#f59e0b" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M33 7l4 4-5 1.5" stroke="#f59e0b" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M38 45c-5 4-13 4-18 0" stroke="#e56a2c" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M23 49l-4-4 5-1.5" stroke="#e56a2c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
        <h2 className="kids-portrait-title">横过来，看绘本更棒哦！</h2>
        <p className="kids-portrait-desc">
          专为横屏点读、黑胶熏听与趣味识词打造，
          <br />
          请将手机旋转至横屏体验。
        </p>
        <button type="button" className="kids-portrait-continue" onClick={() => setPortraitDismissed(true)}>
          先继续竖屏看看
        </button>
      </div>
    </div>
  ) : null;

  if (fullBleed) {
    return (
      <div className={`kids-root ${showPortraitHint ? 'has-portrait-gate' : ''}`}>
        {evictionNotice && (
          <div
            className="banner-ok"
            style={{
              position: 'fixed',
              bottom: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 55,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              maxWidth: '90vw',
              background: 'var(--bg-surface)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
            }}
          >
            <span style={{ fontSize: 12 }}>{evictionNotice}</span>
            <button type="button" className="btn-secondary btn-sm" onClick={dismissEvictionNotice}>
              知道了
            </button>
          </div>
        )}
        <Outlet />
        {portraitBanner}
      </div>
    );
  }

  return (
    <div className="kids-root kids-shell-subpage">
      <header className="kids-sub-header">
        <div className="kids-sub-header-left">
          {!user?.mustChangePassword && (
            <button type="button" className="kids-book-back-circle" onClick={() => navigate('/courses')} aria-label="返回首页">
              <ArrowLeftIcon size={20} />
            </button>
          )}
          <h1 className="kids-sub-title">{title}</h1>
        </div>
        <div className="kids-sub-header-right">
          {location.pathname !== '/stats' && !user?.mustChangePassword && (
            <Link to="/stats" className="kids-book-tool-btn">
              <KidsStageIcon kind="journal" size={17} />
              <span>成长手帐</span>
            </Link>
          )}
          {location.pathname !== '/settings' && !user?.mustChangePassword && (
            <Link to="/settings" className="kids-book-tool-btn">
              <KidsStageIcon kind="gear-warm" size={17} />
              <span>设置</span>
            </Link>
          )}
        </div>
      </header>
      <main className="kids-sub-body">
        {evictionNotice && (
          <div
            className="banner-ok"
            style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
          >
            <span>{evictionNotice}</span>
            <button type="button" className="btn-secondary btn-sm" onClick={dismissEvictionNotice}>
              知道了
            </button>
          </div>
        )}
        <Outlet />
      </main>
      {portraitBanner}
    </div>
  );
}
