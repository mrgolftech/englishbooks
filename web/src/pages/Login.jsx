import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BookOpenIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import './Login.css';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo">
            <BookOpenIcon size={28} />
          </div>
          <h1>EnglishBooks 有声绘本馆</h1>
          <p>6 套 438 册分级英语绘本 · 双音轨跟读与词句精讲</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="field">
            <span>用户名</span>
            <input
              type="text"
              autoComplete="username"
              placeholder="请输入账号名"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
            />
          </label>

          <label className="field">
            <span>密码</span>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="请输入密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
            />
          </label>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="login-submit" disabled={submitting}>
            {submitting ? '正在登录...' : '登录进入绘本馆'}
          </button>
        </form>

        <p className="login-notice">
          本平台为受邀制私有绘本馆 ·{' '}
          <Link to="/register" style={{ color: 'var(--accent)', fontWeight: 600 }}>
            有邀请码？点击注册
          </Link>
        </p>
      </div>
    </div>
  );
}
