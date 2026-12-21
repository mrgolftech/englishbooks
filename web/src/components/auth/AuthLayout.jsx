import { useState } from 'react';
import { MoonIcon, SunIcon } from '../Icons';
import AuthShowcase from './AuthShowcase';

export default function AuthLayout({ mode = 'login', badge, title, subtitle, children, footer }) {
  const [isDark, setIsDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark',
  );

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-orb orb-1" aria-hidden="true" />
      <div className="auth-bg-orb orb-2" aria-hidden="true" />
      <div className="auth-bg-dots" aria-hidden="true" />

      <div className="auth-shell">
        <AuthShowcase mode={mode} />

        <section className="auth-panel" aria-label={title}>
          <div className="auth-panel-top">
            <div className="auth-mobile-brand">
              <img src="/logo-mark.svg" alt="趣听绘本 LittleRead" className="mobile-brand-logo" />
              <div className="mobile-brand-text">
                <span className="mobile-brand-name">趣听绘本</span>
                <span className="mobile-brand-en">LittleRead · 438 册有声绘本</span>
              </div>
            </div>

            <button
              type="button"
              className="auth-theme-btn"
              onClick={toggleTheme}
              title={isDark ? '切换到浅色主题' : '切换到深色主题'}
              aria-label={isDark ? '切换到浅色主题' : '切换到深色主题'}
            >
              {isDark ? <SunIcon size={17} /> : <MoonIcon size={17} />}
              <span>{isDark ? '浅色' : '深色'}</span>
            </button>
          </div>

          <div className="auth-mobile-highlights" aria-hidden="true">
            <span>438 册分级绘本</span>
            <span>双音轨跟读</span>
            <span>点词查美音</span>
          </div>

          <div className="auth-card-body">
            {badge && <div className="auth-greeting">{badge}</div>}
            <h1 className="auth-title">{title}</h1>
            <p className="auth-subtitle">{subtitle}</p>

            {children}

            {footer && <div className="auth-footer">{footer}</div>}

            <div className="auth-trust-note">
              <span>支持最多 3 台家庭设备同时在线</span>
              <span className="trust-sep">·</span>
              <span>阅读进度与生词本云端同步</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
