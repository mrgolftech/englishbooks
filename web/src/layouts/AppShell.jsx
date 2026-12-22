import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftIcon,
  BookmarkIcon,
  BookOpenIcon,
  ChartIcon,
  CollapseIcon,
  DownloadIcon,
  HeartIcon,
  LogoutIcon,
  MoonIcon,
  SettingsIcon,
  ShieldIcon,
  SparklesIcon,
  SunIcon,
  UserIcon,
} from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useViewport } from '../hooks/useViewport';
import './AppShell.css';

const PHONE_SUBPAGE_TITLES = {
  '/favorites': '我的收藏',
  '/stats': '学习统计',
  '/settings': '个人设置与设备',
  '/admin': '管理后台',
};

export default function AppShell() {
  const { user, isAdmin, preferences, updatePreferences, logout, evictionNotice, dismissEvictionNotice } = useAuth();
  const pwa = usePwaInstall();
  const { isPhone, isTablet } = useViewport();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(isTablet);

  useEffect(() => {
    if (isTablet) setCollapsed(true);
    else if (!isPhone) setCollapsed(false);
  }, [isTablet, isPhone]);

  const isDark = preferences.theme === 'dark';
  const toggleTheme = () => {
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  const navItems = [
    { to: '/', label: '绘本馆', icon: BookOpenIcon, end: true },
    { to: '/favorites', label: '收藏', icon: HeartIcon },
    { to: '/notebooks', label: '生词本', icon: BookmarkIcon },
    { to: '/review', label: '复习', icon: SparklesIcon },
    { to: '/stats', label: '统计', icon: ChartIcon },
    { to: '/settings', label: '设置', icon: SettingsIcon },
  ];
  if (isAdmin) {
    navItems.push({ to: '/admin', label: '管理后台', icon: ShieldIcon });
  }

  const subpageTitle = PHONE_SUBPAGE_TITLES[location.pathname];
  const isMeSection = location.pathname === '/me' || Boolean(subpageTitle);
  const canPhoneBack = Boolean(subpageTitle && !user?.mustChangePassword);

  const mobileTabs = [
    { to: '/', label: '书架', icon: BookOpenIcon, end: true },
    { to: '/notebooks', label: '生词', icon: BookmarkIcon },
    { to: '/review', label: '复习', icon: SparklesIcon },
    { to: '/me', label: '我', icon: UserIcon, activeOverride: isMeSection },
  ];

  return (
    <div className={`shell ${isPhone ? 'shell-phone' : collapsed ? 'shell-collapsed' : 'shell-expanded'}`}>
      {!isPhone && (
        <aside className="shell-sidebar" aria-label="主导航">
          <div className="sidebar-brand">
            <div className="brand-identity">
              <img src="/logo-mark.svg" alt="趣听绘本 LittleRead" className="brand-logo" />
              {!collapsed && (
                <div className="brand-text">
                  <span className="brand-title">趣听绘本</span>
                  <span className="brand-sub">LittleRead</span>
                </div>
              )}
            </div>
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? '展开侧边栏' : '收起侧边栏'}
              aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
              aria-expanded={!collapsed}
            >
              <CollapseIcon size={18} />
            </button>
          </div>

          <nav className="sidebar-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={item.label}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={20} />
                  {!collapsed && <span className="nav-label">{item.label}</span>}
                </NavLink>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            {pwa.canPrompt && (
              <button
                type="button"
                className="icon-btn"
                onClick={pwa.promptInstall}
                title="安装到桌面"
              >
                <DownloadIcon size={19} />
                {!collapsed && <span>安装到桌面</span>}
              </button>
            )}
            <button type="button" className="icon-btn" onClick={toggleTheme} title="切换明暗主题">
              {isDark ? <SunIcon size={19} /> : <MoonIcon size={19} />}
              {!collapsed && <span>{isDark ? '浅色主题' : '深色主题'}</span>}
            </button>
            <div className="sidebar-user">
              {!collapsed && (
                <div className="user-meta">
                  <div className="user-name">{user?.displayName || user?.username}</div>
                  <div className="user-role">{isAdmin ? '管理员' : '家庭成员'}</div>
                </div>
              )}
              <button type="button" className="logout-btn" onClick={logout} title="退出登录">
                <LogoutIcon size={18} />
              </button>
            </div>
          </div>
        </aside>
      )}

      {isPhone && (
        <header className={`phone-header ${subpageTitle ? 'phone-header-subpage' : ''}`}>
          {subpageTitle ? (
            <>
              <div className="phone-header-left">
                {canPhoneBack && (
                  <button
                    type="button"
                    className="phone-back-btn"
                    onClick={() => navigate('/me')}
                    aria-label="返回"
                  >
                    <ArrowLeftIcon size={20} />
                    <span>返回</span>
                  </button>
                )}
              </div>
              <span className="phone-subpage-title">{subpageTitle}</span>
              <div className="phone-actions">
                <button type="button" className="phone-icon-btn" onClick={toggleTheme} title="切换主题">
                  {isDark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="phone-brand">
                <img src="/logo-mark.svg" alt="趣听绘本 LittleRead" className="brand-logo small" />
                <div className="brand-text">
                  <span className="brand-title">趣听绘本</span>
                  <span className="brand-sub">LittleRead</span>
                </div>
              </div>
              <div className="phone-actions">
                <button type="button" className="phone-icon-btn" onClick={toggleTheme} title="切换主题">
                  {isDark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
                </button>
              </div>
            </>
          )}
        </header>
      )}

      <main className="shell-main">
        {evictionNotice && (
          <div
            className="banner-ok"
            style={{
              maxWidth: 1480,
              margin: '0 auto 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span>{evictionNotice}</span>
            <button type="button" className="btn-secondary btn-sm" onClick={dismissEvictionNotice}>
              知道了
            </button>
          </div>
        )}
        <Outlet />
      </main>

      {isPhone && (
        <nav className="phone-tabbar" aria-label="底部导航">
          {mobileTabs.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `tab-link ${item.activeOverride ?? isActive ? 'active' : ''}`
                }
              >
                <Icon size={21} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
