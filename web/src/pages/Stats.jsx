import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';

export default function Stats() {
  const [stats, setStats] = useState(null);
  const [series, setSeries] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch('/api/user/stats'),
      apiFetch('/api/series'),
      apiFetch('/api/user/recent?limit=8'),
    ])
      .then(([st, sr, rc]) => {
        if (!active) return;
        setStats(st.stats);
        setSeries(sr.series || []);
        setRecent(rc.items || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <div className="page-wrap"><div className="panel-card">正在统计学习数据...</div></div>;

  const mins = Math.round((stats?.totalDurationSec || 0) / 60);

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <h1>学习统计</h1>
          <p>跨手机、平板、电脑三端实时同步的阅读与词汇记录</p>
        </div>
      </header>

      <section className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">已读绘本</span>
          <strong className="stat-value">{stats?.startedBooks ?? 0}</strong>
          <span className="stat-sub">其中已读完 {stats?.completedBooks ?? 0} 册</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">累计听读时长</span>
          <strong className="stat-value">{mins} 分钟</strong>
          <span className="stat-sub">活跃学习 {stats?.activeDaysCount ?? 0} 天</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">生词本词汇</span>
          <strong className="stat-value">{stats?.vocabCount ?? 0}</strong>
          <span className="stat-sub">今日待复习 {stats?.dueReviewCount ?? 0} 词</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">累计复习次数</span>
          <strong className="stat-value">{stats?.totalReviews ?? 0}</strong>
          <span className="stat-sub">已收藏绘本 {stats?.favoriteBooks ?? 0} 册</span>
        </div>
      </section>

      <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>各系列阅读进度</h2>
        {series.map((s) => {
          const pct = s.bookCount ? Math.round((s.completedCount / s.bookCount) * 100) : 0;
          return (
            <div key={s.slug} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <strong>{s.title}</strong>
                <span style={{ color: 'var(--text-secondary)' }}>
                  已读完 {s.completedCount} / {s.bookCount} 册（已开读 {s.readCount} 册）
                </span>
              </div>
              <div className="book-progress" style={{ height: 8, marginTop: 0 }}>
                <div className="book-progress-bar" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </section>

      {recent.length > 0 && (
        <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>最近阅读记录</h2>
          {recent.map((r) => (
            <div key={r.bookId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <Link to={`/read/${r.bookId}`} style={{ fontWeight: 700, fontSize: 14 }}>
                  {r.title}
                </Link>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {r.seriesTitle} #{r.number} · {r.completed ? '已读完' : `第 ${r.lastPage || 1} 页`}
                </div>
              </div>
              <Link to={`/read/${r.bookId}`} className="btn-secondary btn-sm">继续读</Link>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
