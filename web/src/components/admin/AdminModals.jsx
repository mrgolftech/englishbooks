import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client';
import Modal from '../Modal';

const FORM_STYLE = { display: 'flex', flexDirection: 'column', gap: 12 };
const SELECT_STYLE = { minHeight: 42, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border-strong)', background: 'var(--bg-page)' };
const parseMax = (val) => (val.trim() === '' ? null : Number(val.trim()));

function RoleAndLimitFields({ role, setRole, maxDevices, setMaxDevices }) {
  return (
    <>
      <label className="field">
        <span>账号角色</span>
        <select value={role} onChange={(e) => setRole(e.target.value)} style={SELECT_STYLE}>
          <option value="member">家庭成员（普通用户）</option>
          <option value="admin">管理员</option>
        </select>
      </label>
      <label className="field">
        <span>同时在线设备上限（留空默认 3 台，填 0 不限）</span>
        <input type="number" min={0} max={50} value={maxDevices} onChange={(e) => setMaxDevices(e.target.value)} placeholder="默认 3 台" />
      </label>
    </>
  );
}

export function CreateUserModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ username: '', displayName: '', email: '', password: '', role: 'member', maxDevices: '', mustChange: true });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((p) => ({ ...p, [k]: typeof v === 'object' ? v.target.value : v }));

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: {
          username: form.username.trim(),
          displayName: form.displayName.trim() || form.username.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          maxDevices: parseMax(form.maxDevices),
          mustChangePassword: form.mustChange,
        },
      });
      setForm({ username: '', displayName: '', email: '', password: '', role: 'member', maxDevices: '', mustChange: true });
      onCreated();
      onClose();
    } catch (ex) {
      setErr(ex?.message || '创建失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="新建账号" ariaLabel="新建用户" onClose={onClose}>
      <form onSubmit={submit} style={FORM_STYLE}>
        <label className="field"><span>用户名（3-32 位字母/数字/下划线）</span><input value={form.username} onChange={set('username')} required placeholder="如：kid_emma" /></label>
        <label className="field"><span>显示昵称</span><input value={form.displayName} onChange={set('displayName')} placeholder="如：小宝" /></label>
        <label className="field"><span>邮箱（选填）</span><input type="email" value={form.email} onChange={set('email')} placeholder="如：parent@example.com" /></label>
        <label className="field"><span>初始密码（至少 6 位）</span><input type="text" value={form.password} onChange={set('password')} required minLength={6} placeholder="设置初始密码" /></label>
        <RoleAndLimitFields role={form.role} setRole={set('role')} maxDevices={form.maxDevices} setMaxDevices={set('maxDevices')} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={form.mustChange} onChange={(e) => set('mustChange')(e.target.checked)} />
          <span>首次登录提醒修改密码</span>
        </label>
        {err && <div className="banner-err">{err}</div>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? '正在创建...' : '确认创建'}</button>
      </form>
    </Modal>
  );
}

export function ResetPasswordModal({ user, onClose, onDone }) {
  const [newPassword, setNewPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setNewPassword(''); setErr(''); }, [user?.id]);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await apiFetch(`/api/admin/users/${user.id}/reset-password`, { method: 'POST', body: { newPassword, mustChangePassword: true } });
      setNewPassword('');
      onDone(`已重置 ${user.username} 的密码并强制下线其全部设备`);
      onClose();
    } catch (ex) {
      setErr(ex?.message || '重置失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(user)} title={`重置密码：${user?.username || ''}`} ariaLabel="重置密码" onClose={onClose}>
      <form onSubmit={submit} style={FORM_STYLE}>
        <label className="field"><span>新密码（至少 6 位）</span><input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} /></label>
        {err && <div className="banner-err">{err}</div>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? '提交中...' : '确认重置并踢下线'}</button>
      </form>
    </Modal>
  );
}

export function UserDevicesModal({ user, devices, onKick, onSaveLimit, onClose }) {
  const [limitInput, setLimitInput] = useState('');
  const [limitErr, setLimitErr] = useState('');
  const [savingLimit, setSavingLimit] = useState(false);

  useEffect(() => {
    setLimitInput(user?.maxDevices == null ? '' : String(user.maxDevices));
    setLimitErr('');
  }, [user?.id, user?.maxDevices]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!onSaveLimit) return;
    setLimitErr('');
    setSavingLimit(true);
    try {
      await onSaveLimit(user.id, parseMax(limitInput));
    } catch (ex) {
      setLimitErr(ex?.message || '保存设备上限失败');
    } finally {
      setSavingLimit(false);
    }
  };

  return (
    <Modal open={Boolean(user)} title={`设备管理：${user?.username || ''}`} ariaLabel="用户设备管理" onClose={onClose}>
      {user && (
        <>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <span>最近 IP：<code>{user.lastLoginIp || '-'}</code></span>
            {user.registeredIp && <span>注册 IP：<code>{user.registeredIp}</code></span>}
            {user.inviteCode && <span>邀请码：<code>{user.inviteCode}</code></span>}
            {user.activeIpCount >= 2 && <span className="badge-warn">当前 {user.activeIpCount} 个不同 IP 在线</span>}
          </div>
          <form onSubmit={handleSave} style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <label className="field" style={{ flex: 1 }}>
              <span>设备上限（留空默认 3，0 不限；当前生效：{user.effectiveMaxDevices || '不限'}）</span>
              <input type="number" min={0} max={50} value={limitInput} onChange={(e) => setLimitInput(e.target.value)} placeholder="默认 3" />
            </label>
            <button type="submit" className="btn-secondary" disabled={savingLimit} style={{ minHeight: 46 }}>保存上限</button>
          </form>
          {limitErr && <div className="banner-err">{limitErr}</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
            {devices.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>暂无登录设备记录</p>
            ) : (
              devices.map((d) => (
                <div key={d.deviceId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: 13 }}>{d.deviceName || d.deviceId}</strong>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                      {d.deviceType} · IP: <code>{d.ipAddress || '-'}</code> · {d.revokedAt ? '已下线' : `活跃 ${d.lastSeenAt}`}
                    </div>
                  </div>
                  {!d.revokedAt && <button type="button" className="btn-danger btn-sm" onClick={() => onKick(user.id, d.deviceId)}>踢下线</button>}
                </div>
              ))
            )}
          </div>
          <button type="button" className="btn-danger" onClick={() => onKick(user.id, 'all')}>强制下线该用户全部设备</button>
        </>
      )}
    </Modal>
  );
}

export function EditUserModal({ user, onClose, onSaved }) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [maxDevices, setMaxDevices] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDisplayName(user?.displayName || '');
    setEmail(user?.email || '');
    setRole(user?.role || 'member');
    setMaxDevices(user?.maxDevices == null ? '' : String(user.maxDevices));
    setErr('');
  }, [user?.id, user?.displayName, user?.email, user?.role, user?.maxDevices]);

  const submit = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) { setErr('显示昵称不能为空'); return; }
    setErr('');
    setBusy(true);
    try {
      const res = await apiFetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        body: { displayName: displayName.trim(), email: email.trim(), role, maxDevices: parseMax(maxDevices) },
      });
      const extra = res.evictedDevices > 0 ? `（并自动下线 ${res.evictedDevices} 台超限旧设备）` : '';
      onSaved(`已更新账号 ${user.username} 的资料${extra}`);
      onClose();
    } catch (ex) {
      setErr(ex?.message || '保存失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={Boolean(user)} title={`编辑账号：${user?.username || ''}`} ariaLabel="编辑用户资料" onClose={onClose}>
      <form onSubmit={submit} style={FORM_STYLE}>
        <label className="field"><span>显示昵称</span><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required placeholder="请输入显示昵称" /></label>
        <label className="field"><span>邮箱（留空则清空）</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="如：parent@example.com" /></label>
        <RoleAndLimitFields role={role} setRole={setRole} maxDevices={maxDevices} setMaxDevices={setMaxDevices} />
        {err && <div className="banner-err">{err}</div>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? '保存中...' : '保存修改'}</button>
      </form>
    </Modal>
  );
}
