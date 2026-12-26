import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import {
  ArrowRightIcon,
  ChartIcon,
  DownloadIcon,
  HeartIcon,
  LogoutIcon,
  MoonIcon,
  SettingsIcon,
  ShieldIcon,
  SunIcon,
} from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useViewport } from '../hooks/useViewport';
import './Me.css';

const THEME_LABELS = { light: '浅色', dark: '深色', system: '跟随系统' };

export default function Me() {
  const { user, isAdmin, preferences, updatePreferences, logout } = useAuth();
  const pwa = usePwaInstall();
  const { isKidsLandscape, isNativeApp } = useViewport();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    let active = true;
    apiFetch('/api/user/stats')
      .then((res) => {
        if (active) setStats(res.stats || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const displayName = user?.displayName || user?.username || '读者';
  const avatarText = displayName.trim().slice(0, 1).toUpperCase();
  const isDark = preferences.theme === 'dark';
  const mins = stats ? Math.round((stats.totalDurationSec || 0) / 60) : null;

  const handleToggleTheme = () => {
    updatePreferences({ theme: isDark ? 'light' : 'dark' });
  };

  const handleInstallAction = async () => {
    if (pwa.canPrompt) {
      await pwa.promptInstall();
      return;
    }
    navigate('/settings');
  };

  if (isKidsLandscape) {
    return (
      <div className="kids-subpage-fit">
        <div className="kids-me-split">
          <div className="kids-pane-card" style={{ justifyContent: 'space-between' }}>
            <div className="me-profile-top">
              <div className="me-avatar" aria-hidden="true">{avatarText}</div>
              <div className="me-identity">
                <div className="me-name-row">
                  <h2 className="me-name" style={{ fontSize: 18 }}>{displayName}</h2>
                  <span className="me-role-pill">{isAdmin ? '管理员' : '家庭成员'}</span>
                </div>
                <div className="me-sub">账号：{user?.username}</div>
              </div>
            </div>
            <div className="me-metrics">
              <Link to="/stats" className="me-metric">
                <strong className="me-metric-val">{stats ? stats.completedBooks : '—'}</strong>
                <span className="me-metric-label">已读完（册）</span>
              </Link>
              <Link to="/stats" className="me-metric">
                <strong className="me-metric-val">{mins ?? '—'}</strong>
                <span className="me-metric-label">累计听读（分）</span>
              </Link>
              <Link to="/review" className="me-metric">
                <strong className="me-metric-val">{stats ? stats.dueReviewCount : '—'}</strong>
                <span className="me-metric-label">待复习（词）</span>
              </Link>
            </div>
            <button type="button" className="me-logout-btn" style={{ minHeight: 38 }} onClick={logout}>
              <LogoutIcon size={16} />
              <span>退出登录</span>
            </button>
          </div>

          <div className="kids-pane-card">
            <div className="kids-pane-scroll">
              <div className="me-group">
                <Link to="/favorites" className="me-row">
                  <span className="me-row-icon accent"><HeartIcon size={18} /></span>
                  <span className="me-row-title">我的收藏</span>
                  <span className="me-row-meta">{stats ? `${stats.favoriteBooks} 册` : ''}</span>
                  <ArrowRightIcon size={16} className="me-chevron" />
                </Link>
                <Link to="/stats" className="me-row">
                  <span className="me-row-icon success"><ChartIcon size={18} /></span>
                  <span className="me-row-title">学习统计</span>
                  <span className="me-row-meta">{stats ? `活跃 ${stats.activeDaysCount} 天` : ''}</span>
                  <ArrowRightIcon size={16} className="me-chevron" />
                </Link>
                <Link to="/settings" className="me-row">
                  <span className="me-row-icon"><SettingsIcon size={18} /></span>
                  <span className="me-row-title">个人设置与设备</span>
                  <span className="me-row-meta">资料 · 改密 · 设备</span>
                  <ArrowRightIcon size={16} className="me-chevron" />
                </Link>
                {isAdmin && (
                  <Link to="/admin" className="me-row">
                    <span className="me-row-icon accent"><ShieldIcon size={18} /></span>
                    <span className="me-row-title">管理后台</span>
                    <span className="me-row-meta">用户 · 课程源</span>
                    <ArrowRightIcon size={16} className="me-chevron" />
                  </Link>
                )}
                <button type="button" className="me-row" onClick={handleToggleTheme}>
                  <span className="me-row-icon">{isDark ? <SunIcon size={18} /> : <MoonIcon size={18} />}</span>
                  <span className="me-row-title">外观主题</span>
                  <span className="me-row-meta">{THEME_LABELS[preferences.theme] || '浅色'}</span>
                  <ArrowRightIcon size={16} className="me-chevron" />
                </button>
                {!isNativeApp && (
                  <button type="button" className="me-row" onClick={handleInstallAction}>
                    <span className="me-row-icon"><DownloadIcon size={18} /></span>
                    <span className="me-row-title">安装到桌面（PWA）</span>
                    <span className="me-row-meta">{pwa.isInstalled ? '已安装' : '查看'}</span>
                    <ArrowRightIcon size={16} className="me-chevron" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrap me-page">
      <section className="me-profile-card" aria-label="个人概览">
        <div className="me-profile-top">
          <div className="me-avatar" aria-hidden="true">{avatarText}</div>
          <div className="me-identity">
            <div className="me-name-row">
              <h1 className="me-name">{displayName}</h1>
              <span className="me-role-pill">{isAdmin ? '管理员' : '家庭成员'}</span>
            </div>
            <div className="me-sub">
              账号：{user?.username}
              {user?.email ? ` · ${user.email}` : ''}
            </div>
          </div>
        </div>
        <div className="me-metrics">
          <Link to="/stats" className="me-metric">
            <strong className="me-metric-val">{stats ? stats.completedBooks : '—'}</strong>
            <span className="me-metric-label">已读完（册）</span>
          </Link>
          <Link to="/stats" className="me-metric">
            <strong className="me-metric-val">{mins ?? '—'}</strong>
            <span className="me-metric-label">累计听读（分）</span>
          </Link>
          <Link to="/review" className="me-metric">
            <strong className="me-metric-val">{stats ? stats.dueReviewCount : '—'}</strong>
            <span className="me-metric-label">待复习（词）</span>
          </Link>
        </div>
      </section>

      <section className="me-section" aria-label="我的学习">
        <div className="me-section-title">我的学习</div>
        <div className="me-group">
          <Link to="/favorites" className="me-row">
            <span className="me-row-icon accent"><HeartIcon size={19} /></span>
            <span className="me-row-title">我的收藏</span>
            <span className="me-row-meta">{stats ? `${stats.favoriteBooks} 册` : ''}</span>
            <ArrowRightIcon size={17} className="me-chevron" />
          </Link>
          <Link to="/stats" className="me-row">
            <span className="me-row-icon success"><ChartIcon size={19} /></span>
            <span className="me-row-title">学习统计</span>
            <span className="me-row-meta">{stats ? `活跃 ${stats.activeDaysCount} 天` : ''}</span>
            <ArrowRightIcon size={17} className="me-chevron" />
          </Link>
        </div>
      </section>

      <section className="me-section" aria-label="账号与管理">
        <div className="me-section-title">账号与管理</div>
        <div className="me-group">
          <Link to="/settings" className="me-row">
            <span className="me-row-icon"><SettingsIcon size={19} /></span>
            <span className="me-row-title">个人设置与设备</span>
            <span className="me-row-meta">资料 · 改密 · 设备</span>
            <ArrowRightIcon size={17} className="me-chevron" />
          </Link>
          {isAdmin && (
            <Link to="/admin" className="me-row">
              <span className="me-row-icon accent"><ShieldIcon size={19} /></span>
              <span className="me-row-title">管理后台</span>
              <span className="me-row-meta">用户 · 邀请码 · 审计</span>
              <ArrowRightIcon size={17} className="me-chevron" />
            </Link>
          )}
          <button type="button" className="me-row" onClick={handleToggleTheme}>
            <span className="me-row-icon">{isDark ? <SunIcon size={19} /> : <MoonIcon size={19} />}</span>
            <span className="me-row-title">外观主题</span>
            <span className="me-row-meta">{THEME_LABELS[preferences.theme] || '浅色'}</span>
            <ArrowRightIcon size={17} className="me-chevron" />
          </button>
          <button type="button" className="me-row" onClick={handleInstallAction}>
            <span className="me-row-icon"><DownloadIcon size={19} /></span>
            <span className="me-row-title">安装到桌面（PWA）</span>
            <span className="me-row-meta">
              {pwa.isInstalled ? '已安装' : pwa.canPrompt ? '一键安装' : '查看指引'}
            </span>
            <ArrowRightIcon size={17} className="me-chevron" />
          </button>
        </div>
      </section>

      <button type="button" className="me-logout-btn" onClick={logout}>
        <LogoutIcon size={17} />
        <span>退出登录</span>
      </button>
    </div>
  );
}
