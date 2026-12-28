import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { DownloadIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useViewport } from '../hooks/useViewport';

export default function Settings() {
  const { user, isAdmin, refreshMe, setToken, logout } = useAuth();
  const pwa = usePwaInstall();
  const { isNativeApp } = useViewport();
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
  const [kidsTab, setKidsTab] = useState(() => (forcePwd ? 'password' : 'profile'));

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
    <div className="kids-settings-fit">
        <aside className="kids-settings-nav" aria-label="设置分类">
          <div className="kids-settings-user">
            <strong style={{ fontSize: 13.5 }}>{user?.displayName || user?.username}</strong>
            <span style={{ fontSize: 11, color: 'var(--kids-muted)' }}>@{user?.username} · {isAdmin ? '管理员' : '家庭成员'}</span>
          </div>
          <div className="kids-settings-tabs" role="tablist">
            {[
              ['profile', '个人资料'],
              ['password', '修改密码'],
              ['devices', `登录设备 (${devices.length}/${maxDevices || '∞'})`],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kidsTab === k}
                className={`kids-settings-tab ${kidsTab === k ? 'active' : ''}`}
                onClick={() => setKidsTab(k)}
              >
                <span>{label}</span>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
            {isAdmin && (
              <Link to="/admin" className="btn-secondary btn-sm" style={{ width: '100%', justifyContent: 'center' }}>
                管理后台
              </Link>
            )}
            <button type="button" className="btn-danger btn-sm" style={{ width: '100%' }} onClick={logout}>
              退出登录
            </button>
          </div>
        </aside>

        <section className="kids-settings-pane" aria-label="设置详情">
          {forcePwd && (
            <div className="banner-err">当前密码为初始密码或管理员已重置，请立即修改为您自己的新密码。</div>
          )}
          {kidsTab === 'profile' && (
            <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 15 }}>个人资料</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <label className="field">
                  <span>显示昵称</span>
                  <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
                </label>
                <label className="field">
                  <span>邮箱</span>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="parent@example.com" />
                </label>
              </div>
              {!isNativeApp && (pwa.canPrompt || pwa.isInstalled) && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 10px', borderRadius: 10, background: 'var(--bg-page)', border: '1px solid var(--kids-border)' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--kids-muted)', fontWeight: 600 }}>
                    {pwa.isInstalled ? '已添加到桌面应用模式' : '添加到主屏幕，全屏启动更流畅'}
                  </span>
                  {pwa.canPrompt && !pwa.isInstalled && (
                    <button type="button" className="btn-secondary btn-sm" onClick={handleInstallPwa}>
                      <DownloadIcon size={14} /><span>安装到桌面</span>
                    </button>
                  )}
                </div>
              )}
              {pwaMsg && <div className="banner-ok">{pwaMsg}</div>}
              {profileMsg.text && <div className={profileMsg.type === 'ok' ? 'banner-ok' : 'banner-err'}>{profileMsg.text}</div>}
              <div>
                <button type="submit" className="btn-primary" style={{ minWidth: 140 }}>保存资料</button>
              </div>
            </form>
          )}
          {kidsTab === 'password' && (
            <form onSubmit={changePassword} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 15 }}>修改密码</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
                <label className="field">
                  <span>当前密码</span>
                  <input type="password" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} required />
                </label>
                <label className="field">
                  <span>新密码（至少 6 位）</span>
                  <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required minLength={6} />
                </label>
              </div>
              {pwdMsg.text && <div className={pwdMsg.type === 'ok' ? 'banner-ok' : 'banner-err'}>{pwdMsg.text}</div>}
              <div>
                <button type="submit" className="btn-primary" style={{ minWidth: 140 }}>更新密码</button>
              </div>
            </form>
          )}
          {kidsTab === 'devices' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0, flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 15 }}>
                  已登录设备（{devices.length}{maxDevices > 0 ? ` / ${maxDevices}` : ''}）
                </h2>
                {maxDevices > 0 && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>最多同时在线 {maxDevices} 台</span>}
              </div>
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
                {devices.map((d) => (
                  <div key={d.deviceId} className="kids-settings-device-row">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong style={{ fontSize: 13 }}>{d.deviceName || d.deviceId}</strong>
                      {d.isCurrent && <span className="badge-ok" style={{ marginLeft: 6 }}>当前</span>}
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                        {d.deviceType} · {d.lastSeenAt}
                      </div>
                    </div>
                    {!d.isCurrent && (
                      <button type="button" className="btn-danger btn-sm" onClick={() => kickDevice(d.deviceId)}>
                        下线
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    );
}
