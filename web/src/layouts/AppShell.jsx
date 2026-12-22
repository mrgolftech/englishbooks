import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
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
} from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useViewport } from '../hooks/useViewport';
import './AppShell.css';

export default function AppShell() {
  const { user, isAdmin, preferences, updatePreferences, logout, evictionNotice, dismissEvictionNotice } = useAuth();
  const pwa = usePwaInstall();
  const { isPhone, isTablet } = useViewport();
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

  const mobileTabs = [
    { to: '/', label: '书架', icon: BookOpenIcon, end: true },
    { to: '/notebooks', label: '生词', icon: BookmarkIcon },
    { to: '/review', label: '复习', icon: SparklesIcon },
    { to: '/settings', label: '我的', icon: SettingsIcon },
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
        <header className="phone-header">
          <div className="phone-brand">
            <img src="/logo-mark.svg" alt="趣听绘本 LittleRead" className="brand-logo small" />
            <div className="brand-text">
              <span className="brand-title">趣听绘本</span>
              <span className="brand-sub">LittleRead</span>
            </div>
          </div>
          <div className="phone-actions">
            {isAdmin && (
              <NavLink to="/admin" className="phone-icon-btn" title="管理后台">
                <ShieldIcon size={20} />
              </NavLink>
            )}
            <NavLink to="/favorites" className="phone-icon-btn" title="我的收藏">
              <HeartIcon size={20} />
            </NavLink>
            <button type="button" className="phone-icon-btn" onClick={toggleTheme} title="切换主题">
              {isDark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
            </button>
          </div>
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
                className={({ isActive }) => `tab-link ${isActive ? 'active' : ''}`}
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
