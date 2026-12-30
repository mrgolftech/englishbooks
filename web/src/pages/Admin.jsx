import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import AdminCoursesPanel from '../components/admin/AdminCoursesPanel';
import AdminInvitesPanel from '../components/admin/AdminInvitesPanel';
import { CreateUserModal, EditUserModal, ResetPasswordModal, UserDevicesModal } from '../components/admin/AdminModals';
import { useViewport } from '../hooks/useViewport';
import '../styles/kids/subpages.css';
import '../styles/admin.css';

const ACTION_LABELS = {
  create_user: '后台建号',
  update_user: '修改用户',
  reset_password: '重置密码',
  kick_device: '踢出设备',
  create_invite: '生成邀请码',
  revoke_invite: '作废邀请码',
  invite_register: '邀请码注册',
};

function UserActions({ user, onEdit, onDevices, onReset, onToggle }) {
  return (
    <>
      <button type="button" className="btn-secondary btn-sm" onClick={() => onEdit(user)}>编辑</button>
      <button type="button" className="btn-secondary btn-sm" onClick={() => onDevices(user)}>设备</button>
      <button type="button" className="btn-secondary btn-sm" onClick={() => onReset(user)}>重置密码</button>
      <button type="button" className={user.status === 'active' ? 'btn-danger btn-sm' : 'btn-primary btn-sm'} onClick={() => onToggle(user)}>
        {user.status === 'active' ? '停用' : '启用'}
      </button>
    </>
  );
}

export default function Admin() {
  const { isDesktop } = useViewport();
  const isCompactAdmin = !isDesktop;
  const [tab, setTab] = useState('users');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [logs, setLogs] = useState([]);
  const [health, setHealth] = useState(null);
  const [loadedTabs, setLoadedTabs] = useState({ invites: false, audit: false, health: false });
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [deviceTarget, setDeviceTarget] = useState(null);
  const [deviceList, setDeviceList] = useState([]);

  const loadOverview = useCallback(async () => {
    const res = await apiFetch('/api/admin/overview');
    setOverview(res.overview);
  }, []);

  const loadUsers = useCallback(async () => {
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    const res = await apiFetch(`/api/admin/users?${qs.toString()}`);
    setUsers(res.users || []);
  }, [q, statusFilter]);

  const loadInvites = useCallback(async () => {
    const res = await apiFetch('/api/admin/invites');
    setInvites(res.invites || []);
    setLoadedTabs((p) => ({ ...p, invites: true }));
  }, []);

  const loadAudit = useCallback(async () => {
    const res = await apiFetch('/api/admin/audit-logs?limit=50');
    setLogs(res.logs || []);
    setLoadedTabs((p) => ({ ...p, audit: true }));
  }, []);

  const loadHealth = useCallback(async () => {
    const res = await apiFetch('/api/admin/content-health');
    setHealth(res.health);
    setLoadedTabs((p) => ({ ...p, health: true }));
  }, []);

  const refreshUsersAndOverview = useCallback(async () => {
    const tasks = [loadOverview(), loadUsers()];
    if (loadedTabs.audit) tasks.push(loadAudit());
    await Promise.all(tasks);
  }, [loadOverview, loadUsers, loadAudit, loadedTabs.audit]);

  useEffect(() => {
    loadOverview().catch((e) => setFeedback({ type: 'err', text: e?.message || '加载后台数据失败' }));
  }, [loadOverview]);

  useEffect(() => {
    loadUsers().catch((e) => setFeedback({ type: 'err', text: e?.message || '加载用户列表失败' }));
  }, [loadUsers]);

  useEffect(() => {
    if (tab === 'invites' && !loadedTabs.invites) loadInvites().catch(() => {});
    if (tab === 'audit' && !loadedTabs.audit) loadAudit().catch(() => {});
    if (tab === 'health' && !loadedTabs.health) loadHealth().catch(() => {});
  }, [tab, loadedTabs, loadInvites, loadAudit, loadHealth]);

  const handleCreateInvite = async (payload) => {
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiFetch('/api/admin/invites', { method: 'POST', body: payload });
      setFeedback({ type: 'ok', text: `已生成邀请码：${res.invite.code}` });
      const tasks = [loadOverview(), loadInvites()];
      if (loadedTabs.audit) tasks.push(loadAudit());
      await Promise.all(tasks);
    } catch (e) {
      setFeedback({ type: 'err', text: e?.message || '生成邀请码失败' });
      throw e;
    }
  };

  const handleRevokeInvite = async (id, code) => {
    setFeedback({ type: '', text: '' });
    try {
      await apiFetch(`/api/admin/invites/${id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: `已作废邀请码：${code}` });
      const tasks = [loadOverview(), loadInvites()];
      if (loadedTabs.audit) tasks.push(loadAudit());
      await Promise.all(tasks);
    } catch (e) {
      setFeedback({ type: 'err', text: e?.message || '作废失败' });
    }
  };

  const handleCopyText = async (val, label) => {
    try {
      await navigator.clipboard.writeText(val);
      setFeedback({ type: 'ok', text: `已复制${label}：${val}` });
    } catch {
      setFeedback({ type: 'ok', text: `${label}：${val}` });
    }
  };

  const toggleStatus = async (u) => {
    setFeedback({ type: '', text: '' });
    const nextStatus = u.status === 'active' ? 'disabled' : 'active';
    try {
      await apiFetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { status: nextStatus } });
      setFeedback({ type: 'ok', text: `已${nextStatus === 'disabled' ? '停用' : '启用'}账号 ${u.username}` });
      await refreshUsersAndOverview();
    } catch (e) {
      setFeedback({ type: 'err', text: e?.message || '操作失败' });
    }
  };

  const openDevices = async (u) => {
    setDeviceTarget(u);
    const res = await apiFetch(`/api/admin/users/${u.id}/devices`);
    setDeviceList(res.devices || []);
  };

  const handleKickDevice = async (userId, deviceId) => {
    await apiFetch(`/api/admin/users/${userId}/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    const res = await apiFetch(`/api/admin/users/${userId}/devices`);
    setDeviceList(res.devices || []);
    setFeedback({ type: 'ok', text: deviceId === 'all' ? '已强制下线该用户全部设备' : '已踢出指定设备' });
    refreshUsersAndOverview();
  };

  const handleSaveDeviceLimit = async (userId, maxDevices) => {
    const res = await apiFetch(`/api/admin/users/${userId}`, { method: 'PATCH', body: { maxDevices } });
    const devRes = await apiFetch(`/api/admin/users/${userId}/devices`);
    setDeviceList(devRes.devices || []);
    setDeviceTarget((prev) => (prev && prev.id === userId ? { ...prev, ...res.user } : prev));
    const extra = res.evictedDevices > 0 ? `，并自动下线 ${res.evictedDevices} 台超限旧设备` : '';
    setFeedback({ type: 'ok', text: `设备上限已更新${extra}` });
    refreshUsersAndOverview();
  };

  return (
    <div className={isCompactAdmin ? 'kids-admin-fit' : 'page-wrap'}>
      {isCompactAdmin ? (
        <aside className="kids-admin-side" aria-label="后台导航">
          <div className="kids-admin-mini-kpis">
            <div className="kids-admin-mini-kpi"><span>账号</span><strong>{overview?.totalUsers ?? '-'}</strong></div>
            <div className="kids-admin-mini-kpi"><span>设备</span><strong>{overview?.activeDevices ?? '-'}</strong></div>
            <div className="kids-admin-mini-kpi"><span>绘本</span><strong>{overview?.totalBooks ?? '-'}</strong></div>
            <div className="kids-admin-mini-kpi"><span>活跃</span><strong>{overview?.totalReadingRecords ?? '-'}</strong></div>
          </div>
          <div className="kids-settings-tabs" role="tablist">
            {[
              ['users', `用户管理 (${users.length})`],
              ['courses', '课程数据源'],
              ['invites', loadedTabs.invites ? `邀请码 (${invites.length})` : '邀请码'],
              ['audit', loadedTabs.audit ? `审计日志 (${logs.length})` : '审计日志'],
              ['health', '内容健康'],
            ].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} className={`kids-settings-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button type="button" className="btn-primary" style={{ width: '100%' }} onClick={() => setCreateOpen(true)}>+ 新建账号</button>
        </aside>
      ) : (
        <>
          <header className="page-head">
            <div><h1>管理员后台</h1><p>受控账号开通、设备安全下线、审计追踪与媒体健康巡检</p></div>
            <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}>+ 新建账号</button>
          </header>
          {feedback.text && <div className={feedback.type === 'ok' ? 'banner-ok' : 'banner-err'}>{feedback.text}</div>}
          <section className="stat-grid">
            <div className="stat-card"><span className="stat-label">账号总数</span><strong className="stat-value">{overview?.totalUsers ?? '-'}</strong><span className="stat-sub">活跃 {overview?.activeUsers ?? 0} · 停用 {overview?.disabledUsers ?? 0}</span></div>
            <div className="stat-card"><span className="stat-label">在线设备</span><strong className="stat-value">{overview?.activeDevices ?? '-'}</strong><span className="stat-sub">多 IP {overview?.multiIpUsers ?? 0} · 邀请码 {overview?.activeInvites ?? 0}</span></div>
            <div className="stat-card"><span className="stat-label">馆藏绘本</span><strong className="stat-value">{overview?.totalBooks ?? '-'}</strong><span className="stat-sub">共 {overview?.totalSeries ?? 0} 套系列</span></div>
            <div className="stat-card"><span className="stat-label">学习活跃</span><strong className="stat-value">{overview?.totalReadingRecords ?? '-'}</strong><span className="stat-sub">生词 {overview?.totalVocabItems ?? 0} 条</span></div>
          </section>
          <div className="admin-tabs">
            {[['users', `用户管理 (${users.length})`], ['courses', '课程数据源'], ['invites', loadedTabs.invites ? `邀请码 (${invites.length})` : '邀请码'], ['audit', loadedTabs.audit ? `审计日志 (${logs.length})` : '审计日志'], ['health', '内容与媒体健康']].map(([k, label]) => (
              <button key={k} type="button" className={`status-btn ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
        </>
      )}
      <div className={isCompactAdmin ? 'kids-admin-panel' : undefined} style={!isCompactAdmin ? { display: 'contents' } : undefined}>
      {isCompactAdmin && feedback.text && <div className={feedback.type === 'ok' ? 'banner-ok' : 'banner-err'}>{feedback.text}</div>}
      {tab === 'users' && (
        <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: isCompactAdmin ? 8 : 14 }}>
          <div className="filter-bar">
            <input type="search" placeholder="按用户名、昵称、邮箱或 IP 搜索..." value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 200px', minHeight: isCompactAdmin ? 34 : 40, padding: '0 11px', borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--bg-page)', fontSize: isCompactAdmin ? 12.5 : 13.5 }} />
            <div className="status-pills">
              {[['all', '全部'], ['active', '启用中'], ['disabled', '已停用']].map(([v, l]) => (
                <button key={v} type="button" className={`status-btn ${statusFilter === v ? 'active' : ''}`} onClick={() => setStatusFilter(v)}>{l}</button>
              ))}
            </div>
          </div>
          {isCompactAdmin ? (
            <div className="kids-admin-user-grid">
              {users.map((u) => (
                <div key={u.id} className="admin-user-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div><strong>{u.displayName}</strong> <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>@{u.username}</span></div>
                    <span className={u.status === 'active' ? 'badge-ok' : 'badge-warn'}>{u.status === 'active' ? '启用' : '停用'}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>角色：{u.role === 'admin' ? '管理员' : '成员'} · 设备：{u.activeDevices}/{u.effectiveMaxDevices || '不限'} · 已读：{u.booksRead} 册</div>
                  {u.email && <div style={{ fontSize: 12, color: 'var(--text-secondary)', wordBreak: 'break-all' }}>邮箱：{u.email}</div>}
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    <span>最近 IP：<code>{u.lastLoginIp || '-'}</code></span>
                    {u.registeredIp && u.registeredIp !== u.lastLoginIp && <span>注册 IP：<code>{u.registeredIp}</code></span>}
                    {u.inviteCode && <span>码：<code>{u.inviteCode}</code></span>}
                    {u.activeIpCount >= 2 && <span className="badge-warn" title={u.activeIps.join(', ')}>多 IP ({u.activeIpCount})</span>}
                  </div>
                  <div className="admin-card-actions">
                    <UserActions user={u} onEdit={setEditTarget} onDevices={openDevices} onReset={setResetTarget} onToggle={toggleStatus} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>账号</th><th>角色</th><th>状态</th><th>设备数</th><th>来源 / IP 追踪</th><th>已读</th><th>最近登录</th><th>操作</th></tr></thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.displayName}</strong> <span style={{ color: 'var(--text-muted)' }}>@{u.username}</span>
                        {u.email && <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{u.email}</div>}
                        {u.inviteCode && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>邀请码：{u.inviteCode}</div>}
                      </td>
                      <td><span className="badge-muted">{u.role === 'admin' ? '管理员' : '成员'}</span></td>
                      <td><span className={u.status === 'active' ? 'badge-ok' : 'badge-warn'}>{u.status === 'active' ? '启用' : '停用'}</span></td>
                      <td>{u.activeDevices} / {u.effectiveMaxDevices || '不限'}</td>
                      <td style={{ fontSize: 12 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <code>{u.lastLoginIp || '-'}</code>
                          {u.activeIpCount >= 2 && <span className="badge-warn" title={`活跃 IP：${u.activeIps.join(', ')}`}>多 IP ({u.activeIpCount})</span>}
                        </div>
                        {u.registeredIp && u.registeredIp !== u.lastLoginIp && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>注册：{u.registeredIp}</div>}
                      </td>
                      <td>{u.booksRead}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{u.lastLoginAt || '从未登录'}</td>
                      <td><div style={{ display: 'flex', gap: 6 }}><UserActions user={u} onEdit={setEditTarget} onDevices={openDevices} onReset={setResetTarget} onToggle={toggleStatus} /></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {tab === 'courses' && <AdminCoursesPanel />}
      {tab === 'invites' && <AdminInvitesPanel invites={invites} onCreate={handleCreateInvite} onRevoke={handleRevokeInvite} onCopy={handleCopyText} />}
      {tab === 'audit' && (
        <section className="panel-card">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>时间</th><th>操作者</th><th>操作</th><th>目标账号</th><th>来源 IP</th><th>详情</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td style={{ color: 'var(--text-muted)' }}>{l.createdAt}</td>
                    <td>{l.adminUsername}</td>
                    <td><span className="badge-muted">{ACTION_LABELS[l.action] || l.action}</span></td>
                    <td>{l.targetUsername}</td>
                    <td><code>{l.ipAddress || '-'}</code></td>
                    <td style={{ color: 'var(--text-secondary)' }}>{JSON.stringify(l.detail)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === 'health' && health && (
        <section className="stat-grid">
          <div className="stat-card"><span className="stat-label">系列 / 绘本</span><strong className="stat-value">{health.seriesCount} / {health.booksCount}</strong></div>
          <div className="stat-card"><span className="stat-label">总页数</span><strong className="stat-value">{health.pagesCount}</strong></div>
          <div className="stat-card"><span className="stat-label">离线词典 / 补丁</span><strong className="stat-value">{health.dictCount} / {health.patchesCount}</strong></div>
          <div className="stat-card"><span className="stat-label">媒体归档巡检</span><strong className="stat-value">{health.mediaDirExists && health.sampleMissingFiles === 0 ? '健康' : '异常'}</strong><span className="stat-sub">抽检缺失文件：{health.sampleMissingFiles}</span></div>
        </section>
      )}
      </div>
      <CreateUserModal open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setFeedback({ type: 'ok', text: '账号创建成功' }); refreshUsersAndOverview(); }} />
      <EditUserModal user={editTarget} onClose={() => setEditTarget(null)} onSaved={(t) => { setFeedback({ type: 'ok', text: t }); refreshUsersAndOverview(); }} />
      <ResetPasswordModal user={resetTarget} onClose={() => setResetTarget(null)} onDone={(t) => { setFeedback({ type: 'ok', text: t }); refreshUsersAndOverview(); }} />
      <UserDevicesModal user={deviceTarget} devices={deviceList} onKick={handleKickDevice} onSaveLimit={handleSaveDeviceLimit} onClose={() => setDeviceTarget(null)} />
    </div>
  );
}
