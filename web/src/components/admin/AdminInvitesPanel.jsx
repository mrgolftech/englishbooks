import { useState } from 'react';

const STATUS_META = {
  active: { label: '有效', cls: 'badge-ok' },
  exhausted: { label: '已用完', cls: 'badge-muted' },
  expired: { label: '已过期', cls: 'badge-warn' },
  revoked: { label: '已作废', cls: 'badge-warn' },
};

export default function AdminInvitesPanel({ invites, onCreate, onRevoke, onCopy }) {
  const [note, setNote] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [expiresInDays, setExpiresInDays] = useState('7');
  const [customCode, setCustomCode] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onCreate({
        note: note.trim(),
        maxUses: Number(maxUses || 1),
        expiresInDays: expiresInDays.trim() === '' ? null : Number(expiresInDays),
        code: customCode.trim() || undefined,
      });
      setNote('');
      setCustomCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <label className="field" style={{ flex: '1 1 180px' }}>
          <span>备注（给谁用）</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="如：亲友/同事" />
        </label>
        <label className="field" style={{ width: 105 }}>
          <span>可用次数</span>
          <input type="number" min={1} max={100} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} required />
        </label>
        <label className="field" style={{ width: 120 }}>
          <span>有效天数（留空不限）</span>
          <input type="number" min={1} max={365} value={expiresInDays} onChange={(e) => setExpiresInDays(e.target.value)} placeholder="永不过期" />
        </label>
        <label className="field" style={{ width: 160 }}>
          <span>自定义码（留空自动）</span>
          <input value={customCode} onChange={(e) => setCustomCode(e.target.value.toUpperCase())} placeholder="EB-XXXX-XXXX" />
        </label>
        <button type="submit" className="btn-primary" disabled={busy} style={{ minHeight: 46 }}>
          {busy ? '生成中...' : '+ 生成邀请码'}
        </button>
      </form>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>邀请码</th>
              <th>状态</th>
              <th>已用 / 上限</th>
              <th>备注 / 注册账号</th>
              <th>有效期</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {invites.length === 0 ? (
              <tr><td colSpan={6} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 20 }}>暂无邀请码，点击上方按钮即可生成</td></tr>
            ) : (
              invites.map((inv) => {
                const st = STATUS_META[inv.status] || STATUS_META.revoked;
                const link = `${window.location.origin}/register?code=${encodeURIComponent(inv.code)}`;
                return (
                  <tr key={inv.id}>
                    <td><code style={{ fontWeight: 700, fontSize: 13 }}>{inv.code}</code></td>
                    <td><span className={st.cls}>{st.label}</span></td>
                    <td>{inv.usedCount} / {inv.maxUses}</td>
                    <td>
                      <div>{inv.note || '-'}</div>
                      {inv.usedByUsers && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>已注册：{inv.usedByUsers}</div>}
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{inv.expiresAt || '永不过期'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn-secondary btn-sm" onClick={() => onCopy(inv.code, '邀请码')}>复制码</button>
                        <button type="button" className="btn-secondary btn-sm" onClick={() => onCopy(link, '注册链接')}>复制链接</button>
                        {inv.status === 'active' && (
                          <button type="button" className="btn-danger btn-sm" onClick={() => onRevoke(inv.id, inv.code)}>作废</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
