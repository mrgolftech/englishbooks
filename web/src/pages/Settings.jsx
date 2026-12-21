import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function Settings() {
  const { user, isAdmin, preferences, updatePreferences, refreshMe, setToken, logout } = useAuth();
  const location = useLocation();
  const forcePwd = Boolean(user?.mustChangePassword || location.state?.mustChangePassword);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [profileMsg, setProfileMsg] = useState('');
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
  }, [user?.displayName]);

  useEffect(() => {
    loadDevices().catch(() => {});
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg('');
    await apiFetch('/api/auth/profile', { method: 'PUT', body: { displayName } });
    await refreshMe();
    setProfileMsg('昵称已保存');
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
    <div className="page-wrap">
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

      {forcePwd && (
        <div className="banner-err">当前密码为初始密码或管理员已重置，请立即修改为您自己的新密码。</div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <form className="panel-card" onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>个人资料与外观</h2>
          <label className="field">
            <span>显示昵称</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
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
          {profileMsg && <div className="banner-ok">{profileMsg}</div>}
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
          <div key={d.deviceId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
            <div>
              <strong style={{ fontSize: 14 }}>{d.deviceName || d.deviceId}</strong>
              {d.isCurrent && <span className="badge-ok" style={{ marginLeft: 8 }}>当前设备</span>}
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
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
