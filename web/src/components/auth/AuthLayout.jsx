import AuthShowcase from './AuthShowcase';

export default function AuthLayout({ mode = 'login', badge, title, subtitle, children, footer }) {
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
                <span className="mobile-brand-en">LittleRead · 亲子英语启蒙</span>
              </div>
            </div>
          </div>

          <div className="auth-mobile-highlights" aria-hidden="true">
            <span>129 册启蒙课程</span>
            <span>438 册动画精讲</span>
            <span>点词查美音</span>
          </div>

          <div className="auth-card-body">
            {badge && <div className="auth-greeting">{badge}</div>}
            <h1 className="auth-title">{title}</h1>
            <p className="auth-subtitle">{subtitle}</p>

            {children}

            {footer && <div className="auth-footer">{footer}</div>}
          </div>
        </section>
      </div>
    </div>
  );
}
