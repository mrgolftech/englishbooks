import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/auth/AuthLayout';
import { EyeIcon, EyeOffIcon, LockIcon, UserIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { isNativeApp } from '../lib/native';
import './Login.css';

export default function Login() {
  const { login } = useAuth();
  const nativeApp = isNativeApp();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('请输入用户名和密码');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await login(username.trim(), password);
      if (res?.user?.mustChangePassword) {
        navigate('/settings', { replace: true, state: { mustChangePassword: true } });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(err?.message || '登录失败，请检查用户名和密码');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      mode="login"
      badge="欢迎回到家庭书房"
      title="登录趣听绘本"
      subtitle="输入你的家庭账号，继续上次的英语有声阅读旅程"
      footer={
        <p className="auth-switch">
          本平台为受邀制私有绘本馆，还没有账号？
          <Link to="/register" className="auth-switch-link">
            凭邀请码注册 →
          </Link>
        </p>
      }
    >
      <form className="login-form" onSubmit={handleSubmit} autoComplete={nativeApp ? 'off' : 'on'}>
        <label className="field">
          <span>用户名</span>
          <div className="input-wrap">
            <span className="input-icon">
              <UserIcon size={18} />
            </span>
            <input
              type="text"
              autoComplete={nativeApp ? 'off' : 'username'}
              placeholder="请输入账号名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
            />
          </div>
        </label>

        <label className="field">
          <span>密码</span>
          <div className="input-wrap has-toggle">
            <span className="input-icon">
              <LockIcon size={18} />
            </span>
            <input
              type={showPwd ? 'text' : 'password'}
              autoComplete={nativeApp ? 'off' : 'current-password'}
              placeholder="请输入密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
            <button
              type="button"
              className="pwd-toggle"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? '隐藏密码' : '显示密码'}
              tabIndex={-1}
            >
              {showPwd ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
            </button>
          </div>
        </label>

        {error && (
          <div className="login-error" role="alert">
            {error}
          </div>
        )}

        <button type="submit" className="login-submit" disabled={submitting}>
          {submitting ? '正在开启书房...' : '登录进入绘本馆'}
        </button>
      </form>
    </AuthLayout>
  );
}
