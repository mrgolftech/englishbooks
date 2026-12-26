import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { DownloadIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useViewport } from '../hooks/useViewport';
import { setKidsUiOverride } from '../lib/native';

export default function Settings() {
  const { user, isAdmin, preferences, updatePreferences, refreshMe, setToken, logout } = useAuth();
  const pwa = usePwaInstall();
  const { isNativeApp, isKidsLandscape, uiOverride } = useViewport();
  const location = useLocation();
  const forcePwd = Boolean(user?.mustChangePassword || location.state?.mustChangePassword);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [pwaMsg, setPwaMsg] = useState('');
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });
  const [devices, setDevices] = useState([]);
  const [maxDevices, setMaxDevices] = useState(3);

  const loadDevices = async () => {
    const res = await apiFetch('/api/user/devices');
    setDevices(res.devices || []);
    if (typeof res.maxDevices === 'number') setMaxDevices(res.maxDevices);
  };

  useEffect(() => {
    setDisplayName(user?.displayName || '');
    setEmail(user?.email || '');
  }, [user?.displayName, user?.email]);

  useEffect(() => {
    loadDevices().catch(() => {});
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg({ type: '', text: '' });
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: { displayName: displayName.trim(), email: email.trim() },
      });
      await refreshMe();
      setProfileMsg({ type: 'ok', text: '个人资料已保存' });
    } catch (err) {
      setProfileMsg({ type: 'err', text: err?.message || '保存资料失败' });
    }
  };

  const handleInstallPwa = async () => {
    setPwaMsg('');
    const ok = await pwa.promptInstall();
    if (ok) setPwaMsg('已发起桌面应用安装，请在系统弹窗确认。');
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwdMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: { currentPassword: curPwd, newPassword: newPwd },
      });
      if (res.token) setToken(res.token);
      setCurPwd('');
      setNewPwd('');
      await refreshMe(res.token);
      await loadDevices();
      setPwdMsg({ type: 'ok', text: '密码修改成功，其他已登录设备已自动下线。' });
    } catch (err) {
      setPwdMsg({ type: 'err', text: err?.message || '修改密码失败' });
    }
  };

  const kickDevice = async (deviceId) => {
    await apiFetch(`/api/user/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    await loadDevices();
  };

  return (
    <div className="page-wrap" style={isKidsLandscape ? { gap: 12 } : undefined}>
      {isKidsLandscape ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>
            账号：{user?.username} · {isAdmin ? '管理员' : '家庭成员'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {isAdmin && <Link to="/admin" className="btn-secondary btn-sm">进入管理后台</Link>}
            <button type="button" className="btn-danger btn-sm" onClick={logout}>退出登录</button>
          </div>
        </div>
      ) : (
        <header className="page-head">
          <div>
            <h1>个人设置与设备</h1>
            <p>账号：{user?.username} · {isAdmin ? '管理员' : '家庭成员'}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {isAdmin && <Link to="/admin" className="btn-secondary">进入管理后台</Link>}
            <button type="button" className="btn-danger" onClick={logout}>退出登录</button>
          </div>
        </header>
      )}

      {forcePwd && (
        <div className="banner-err">当前密码为初始密码或管理员已重置，请立即修改为您自己的新密码。</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <form className="panel-card" onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>个人资料与外观</h2>
          <label className="field">
            <span>显示昵称</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          </label>
          <label className="field">
            <span>邮箱</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="如：parent@example.com"
            />
          </label>
          <div className="rset-group">
            <span className="rset-label">主题模式</span>
            <div className="rset-pills">
              {[['light', '浅色'], ['dark', '深色'], ['system', '跟随系统']].map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  className={`rset-btn ${preferences.theme === v ? 'active' : ''}`}
                  onClick={() => updatePreferences({ theme: v })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="rset-group">
            <span className="rset-label">界面风格（手机/Pad 横屏自动启用儿童横版）</span>
            <div className="rset-pills">
              {[
                ['auto', '自动适配'],
                ['kids', '儿童横版'],
                ['standard', '标准版'],
              ].map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  className={`rset-btn ${uiOverride === v ? 'active' : ''}`}
                  onClick={() => setKidsUiOverride(v)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {profileMsg.text && (
            <div className={profileMsg.type === 'ok' ? 'banner-ok' : 'banner-err'}>{profileMsg.text}</div>
          )}
          <button type="submit" className="btn-primary">保存资料</button>
        </form>

        <form className="panel-card" onSubmit={changePassword} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>修改密码</h2>
          <label className="field">
            <span>当前密码</span>
            <input type="password" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} required />
          </label>
          <label className="field">
            <span>新密码（至少 6 位）</span>
            <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required minLength={6} />
          </label>
          {pwdMsg.text && <div className={pwdMsg.type === 'ok' ? 'banner-ok' : 'banner-err'}>{pwdMsg.text}</div>}
          <button type="submit" className="btn-primary">更新密码</button>
        </form>
      </div>

      {!isNativeApp && (
      <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="/logo-mark.svg" alt="趣听绘本" style={{ width: 38, height: 38, borderRadius: 10 }} />
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>桌面应用（PWA）</h2>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                将「趣听绘本」添加到手机或电脑桌面，像原生 App 一样全屏快速打开
              </div>
            </div>
          </div>
          {pwa.isInstalled ? (
            <span className="badge-ok">已以桌面应用模式运行</span>
          ) : pwa.canPrompt ? (
            <button type="button" className="btn-primary" onClick={handleInstallPwa}>
              <DownloadIcon size={16} />
              <span>一键安装到桌面</span>
            </button>
          ) : null}
        </div>
        {!pwa.isInstalled && !pwa.canPrompt && (
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {pwa.isIos
              ? 'iPhone / iPad：点击 Safari 底部「分享」按钮，向下滑动选择「添加到主屏幕」，即可在桌面生成「趣听绘本」图标。'
              : !pwa.isSecureContext
                ? '当前为局域网 HTTP 访问，浏览器仅在 HTTPS 域名（如线上站点）或 localhost 下开放一键安装；你仍可通过浏览器菜单「添加到主屏幕」创建快捷方式。'
                : '可点击浏览器地址栏右侧「安装」图标，或在手机浏览器菜单中选择「添加到主屏幕 / 安装应用」。'}
          </div>
        )}
        {pwaMsg && <div className="banner-ok">{pwaMsg}</div>}
      </section>
      )}

      <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>
            我的已登录设备（{devices.length}{maxDevices > 0 ? ` / ${maxDevices}` : ''}）
          </h2>
          {maxDevices > 0 && (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              最多同时在线 {maxDevices} 台设备，超限时自动下线最久未活跃设备
            </span>
          )}
        </div>
        {devices.map((d) => (
          <div key={d.deviceId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong style={{ fontSize: 14 }}>{d.deviceName || d.deviceId}</strong>
              {d.isCurrent && <span className="badge-ok" style={{ marginLeft: 8 }}>当前设备</span>}
              <div style={{ fontSize: 12, color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                类型：{d.deviceType} · 最近活跃：{d.lastSeenAt}
              </div>
            </div>
            {!d.isCurrent && (
              <button type="button" className="btn-danger btn-sm" onClick={() => kickDevice(d.deviceId)}>
                下线
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
