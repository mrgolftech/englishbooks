import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../components/auth/AuthLayout';
import { LockIcon, MailIcon, SmileIcon, TicketIcon, UserIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { isNativeApp } from '../lib/native';
import './Login.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Register() {
  const { register } = useAuth();
  const nativeApp = isNativeApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [inviteCode, setInviteCode] = useState(() => (searchParams.get('code') || '').trim().toUpperCase());
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) return setError('请输入邀请码');
    if (!username.trim()) return setError('请输入用户名');
    if (!displayName.trim()) return setError('请输入显示昵称');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return setError('请输入邮箱地址');
    if (!EMAIL_RE.test(cleanEmail)) return setError('邮箱格式不正确，请检查后重试');
    if (password.length < 6) return setError('密码长度至少为 6 位');
    if (password !== confirmPassword) return setError('两次输入的密码不一致');

    setSubmitting(true);
    setError('');
    try {
      await register({
        inviteCode: inviteCode.trim().toUpperCase(),
        username: username.trim(),
        displayName: displayName.trim(),
        email: cleanEmail,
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
    <AuthLayout
      mode="register"
      badge="受邀开启阅读之旅"
      title="加入趣听绘本 · LittleRead"
      subtitle="凭管理员发放的有效邀请码开通专属英语有声绘本馆账号"
      footer={
        <p className="auth-switch">
          已经拥有家庭账号？
          <Link to="/login" className="auth-switch-link">
            返回登录 →
          </Link>
        </p>
      }
    >
      <form className="login-form compact" onSubmit={handleSubmit} autoComplete={nativeApp ? 'off' : 'on'}>
        <label className="field">
          <span>邀请码</span>
          <div className="input-wrap">
            <span className="input-icon">
              <TicketIcon size={17} />
            </span>
            <input
              type="text"
              placeholder="如：EB-XXXX-XXXX"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              disabled={submitting}
              required
            />
          </div>
        </label>
        <div className="field-row">
          <label className="field">
            <span>用户名</span>
            <div className="input-wrap">
              <span className="input-icon">
                <UserIcon size={17} />
              </span>
              <input
                type="text"
                autoComplete="username"
                placeholder="3-32 位字母数字"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
          </label>
          <label className="field">
            <span>显示昵称</span>
            <div className="input-wrap">
              <span className="input-icon">
                <SmileIcon size={17} />
              </span>
              <input
                type="text"
                placeholder="如：小宝"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
          </label>
        </div>
        <label className="field">
          <span>邮箱</span>
          <div className="input-wrap">
            <span className="input-icon">
              <MailIcon size={17} />
            </span>
            <input
              type="email"
              autoComplete="email"
              placeholder="如：parent@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>
        </label>
        <div className="field-row">
          <label className="field">
            <span>设置密码（≥ 6 位）</span>
            <div className="input-wrap">
              <span className="input-icon">
                <LockIcon size={17} />
              </span>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="请设置密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
          </label>
          <label className="field">
            <span>确认密码</span>
            <div className="input-wrap">
              <span className="input-icon">
                <LockIcon size={17} />
              </span>
              <input
                type="password"
                autoComplete="new-password"
                placeholder="再次输入密码"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
          </label>
        </div>
        {error && <div className="login-error" role="alert">{error}</div>}
        <button type="submit" className="login-submit" disabled={submitting}>
          {submitting ? '正在注册...' : '完成注册并进入绘本馆'}
        </button>
      </form>
    </AuthLayout>
  );
}
