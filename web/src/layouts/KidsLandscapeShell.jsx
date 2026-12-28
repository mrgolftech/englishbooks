import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { useViewport } from '../hooks/useViewport';

const SUBPAGE_TITLES = {
  '/favorites': '我的收藏',
  '/notebooks': '生词本',
  '/review': '智能复习',
  '/stats': '学习统计',
  '/settings': '个人设置与设备',
  '/admin': '管理后台',
};

function isFullBleedKidsRoute(pathname) {
  return pathname === '/courses' || pathname.startsWith('/courses/');
}

export default function KidsLandscapeShell() {
  const { user, evictionNotice, dismissEvictionNotice } = useAuth();
  const { isPortrait, width, isNativeApp } = useViewport();
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const fullBleed = isFullBleedKidsRoute(location.pathname);
  const title = SUBPAGE_TITLES[location.pathname] || '趣听绘本';
  const showPortraitHint = !isNativeApp && isPortrait && width < 700 && !portraitDismissed;

  const portraitBanner = showPortraitHint ? (
    <div className="kids-portrait-banner" role="status">
      <span>横屏使用绘本点读与熏听体验更佳，建议旋转手机横屏浏览</span>
      <button type="button" onClick={() => setPortraitDismissed(true)}>知道了</button>
    </div>
  ) : null;

  if (fullBleed) {
    return (
      <div className="kids-root">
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {!user?.mustChangePassword && (
            <button type="button" className="kids-back-btn" onClick={() => navigate('/courses')}>
              <ArrowLeftIcon size={18} />
              <span>返回首页</span>
            </button>
          )}
          <strong style={{ fontSize: 16 }}>{title}</strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {location.pathname !== '/settings' && !user?.mustChangePassword && (
            <Link to="/settings" className="kids-pill-btn" style={{ minHeight: 34, padding: '0 12px' }}>
              设置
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
