import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../api/client';

const MODE_OPTIONS = [
  { key: 'cdn', title: 'CDN 直连（默认）', desc: '媒体直接走源站 CDN，VPS 零大磁盘与视频流量压力' },
  { key: 'hybrid', title: 'CDN 优先 + 本地兜底', desc: '默认直连 CDN，若外链失效则前端自动无缝切回本机备份' },
  { key: 'local', title: '纯本地离线', desc: '全部视频/音频/图片走本机 /course-media 离线仓库，零外网依赖' },
];

export default function AdminCoursesPanel() {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [probing, setProbing] = useState(false);
  const [probeData, setProbeData] = useState(null);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/course-settings');
      setInfo(res);
    } catch (e) {
      setMsg({ type: 'err', text: e?.message || '加载课程数据源配置失败' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const switchMode = async (mode) => {
    if (saving || info?.mode === mode) return;
    setSaving(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/api/admin/course-settings', { method: 'PUT', body: { mode } });
      setInfo((prev) => (prev ? { ...prev, mode: res.mode } : prev));
      setMsg({ type: 'ok', text: `已将启蒙课程媒体模式切换为「${mode}」，立即对新请求生效` });
    } catch (e) {
      setMsg({ type: 'err', text: e?.message || '切换失败' });
    } finally {
      setSaving(false);
    }
  };

  const runProbe = async () => {
    setProbing(true);
    setMsg({ type: '', text: '' });
    try {
      const res = await apiFetch('/api/admin/course-cdn-probe', { method: 'POST' });
      setProbeData(res);
    } catch (e) {
      setMsg({ type: 'err', text: e?.message || 'CDN 探活失败' });
    } finally {
      setProbing(false);
    }
  };

  if (loading) {
    return (
      <section className="panel-card kids-loading-inline" role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载课程数据源配置…</span>
      </section>
    );
  }

  return (
    <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: 16 }}>启蒙课程数据源与容灾切换</h2>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            课程库：{info?.coursesDbReady ? `已就绪（${info.counts?.sections || 0} 板块 / ${info.counts?.collections || 0} 合集 / ${info.counts?.books || 0} 册 / ${info.counts?.lessons || 0} 课）` : '未导入 courses.db'}
            {' · '}本地离线媒体：{info?.localReady ? `可用 (${info.courseMediaDir})` : '未挂载'}
          </p>
        </div>
        <button type="button" className="btn-secondary" disabled={probing || !info?.coursesDbReady} onClick={runProbe}>
          {probing ? '正在探测 CDN...' : '探测 CDN 连通性'}
        </button>
      </div>

      {msg.text && <div className={msg.type === 'ok' ? 'banner-ok' : 'banner-err'}>{msg.text}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
        {MODE_OPTIONS.map((opt) => {
          const active = info?.mode === opt.key;
          const disabled = saving || (opt.key === 'local' && !info?.localReady);
          return (
            <button
              key={opt.key}
              type="button"
              disabled={disabled}
              onClick={() => switchMode(opt.key)}
              style={{
                padding: 14,
                borderRadius: 'var(--radius-sm)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--border-strong)'}`,
                background: active ? 'var(--accent-soft)' : 'var(--bg-page)',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                opacity: disabled && !active ? 0.55 : 1,
              }}
            >
              <strong style={{ fontSize: 14, color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                {opt.title}{active ? ' · 当前' : ''}
              </strong>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{opt.desc}</span>
            </button>
          );
        })}
      </div>

      {probeData?.results?.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>CDN 域名</th><th>状态</th><th>HTTP 状态码</th><th>响应耗时</th></tr>
            </thead>
            <tbody>
              {probeData.results.map((r) => (
                <tr key={r.host}>
                  <td><code>{r.host}</code></td>
                  <td><span className={r.ok ? 'badge-ok' : 'badge-warn'}>{r.ok ? '正常' : r.error || '异常'}</span></td>
                  <td>{r.status || '-'}</td>
                  <td>{r.latencyMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
