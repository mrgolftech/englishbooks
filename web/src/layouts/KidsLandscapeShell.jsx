import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, MoonIcon, SunIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';

const SUBPAGE_TITLES = {
  '/books': '精讲绘本馆',
  '/favorites': '我的收藏',
  '/notebooks': '生词本',
  '/review': '智能复习',
  '/stats': '学习统计',
  '/me': '个人中心',
  '/settings': '个人设置与设备',
  '/admin': '管理后台',
};

function isFullBleedKidsRoute(pathname) {
  return pathname === '/courses' || pathname.startsWith('/courses/');
}

export default function KidsLandscapeShell() {
  const { user, preferences, updatePreferences, evictionNotice, dismissEvictionNotice } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const fullBleed = isFullBleedKidsRoute(location.pathname);
  const isDark = preferences.theme === 'dark';
  const toggleTheme = () => updatePreferences({ theme: isDark ? 'light' : 'dark' });
  const title = SUBPAGE_TITLES[location.pathname] || '趣听绘本';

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
            <Link to="/settings" className="kids-pill-btn" style={{ minHeight: 36, padding: '0 12px' }}>
              设置
            </Link>
          )}
          <button type="button" className="kids-pill-btn icon-only" style={{ width: 36, minHeight: 36 }} onClick={toggleTheme} title="切换主题">
            {isDark ? <SunIcon size={17} /> : <MoonIcon size={17} />}
          </button>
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
    </div>
  );
}
