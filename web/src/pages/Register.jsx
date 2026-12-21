import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpenIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import './Login.css';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [inviteCode, setInviteCode] = useState(() => (searchParams.get('code') || '').trim().toUpperCase());
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) return setError('请输入邀请码');
    if (!username.trim()) return setError('请输入用户名');
    if (password.length < 6) return setError('密码长度至少为 6 位');
    if (password !== confirmPassword) return setError('两次输入的密码不一致');

    setSubmitting(true);
    setError('');
    try {
      await register({
        inviteCode: inviteCode.trim().toUpperCase(),
        username: username.trim(),
        displayName: displayName.trim() || username.trim(),
        password,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err?.message || '注册失败，请检查邀请码与填写信息');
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
          <h1>邀请码注册</h1>
          <p>凭管理员发放的有效邀请码开通专属绘本馆账号</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label className="field">
            <span>邀请码</span>
            <input
              type="text"
              placeholder="如：EB-XXXX-XXXX"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              disabled={submitting}
              required
            />
          </label>
          <label className="field">
            <span>用户名（3-32 位字母/数字/下划线）</span>
            <input
              type="text"
              autoComplete="username"
              placeholder="如：kid_emma"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          <label className="field">
            <span>显示昵称（选填）</span>
            <input
              type="text"
              placeholder="如：小宝"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={submitting}
            />
          </label>
          <label className="field">
            <span>设置密码（至少 6 位）</span>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="请设置登录密码"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          <label className="field">
            <span>确认密码</span>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="请再次输入密码"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </label>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" className="login-submit" disabled={submitting}>
            {submitting ? '正在注册...' : '完成注册并进入绘本馆'}
          </button>
        </form>

        <p className="login-notice">
          已有账号？<Link to="/login" style={{ color: 'var(--accent)', fontWeight: 600 }}>返回登录</Link>
        </p>
      </div>
    </div>
  );
}
