import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useViewport } from '../hooks/useViewport';

export default function Stats() {
  const { isKidsLandscape } = useViewport();
  const [stats, setStats] = useState(null);
  const [courseStats, setCourseStats] = useState(null);
  const [series, setSeries] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rightTab, setRightTab] = useState('recent');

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
        setCourseStats(st.courseStats || null);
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

  if (loading) {
    return (
      <div className={isKidsLandscape ? 'kids-loading-inline' : 'page-wrap lr-loading-box'} role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在统计学习数据…</span>
      </div>
    );
  }

  const mins = Math.round(((stats?.totalDurationSec || 0) + (courseStats?.totalDurationSec || 0)) / 60);
  const courseMins = Math.round((courseStats?.totalDurationSec || 0) / 60);

  if (isKidsLandscape) {
    const courseRecent = courseStats?.recent || [];
    return (
      <div className="kids-subpage-fit">
        <section className="kids-stats-kpis" aria-label="学习概览">
          <div className="kids-stats-kpi">
            <span className="kids-stats-kpi-lbl">启蒙课程课时</span>
            <strong className="kids-stats-kpi-val">{courseStats?.startedLessons ?? 0}</strong>
            <span className="kids-stats-kpi-sub">已完成 {courseStats?.completedLessons ?? 0} 课 · 测验 {courseStats?.examsTaken ?? 0} 次</span>
          </div>
          <div className="kids-stats-kpi">
            <span className="kids-stats-kpi-lbl">动画精讲已读</span>
            <strong className="kids-stats-kpi-val">{stats?.startedBooks ?? 0}</strong>
            <span className="kids-stats-kpi-sub">已读完 {stats?.completedBooks ?? 0} 册 · 收藏 {stats?.favoriteBooks ?? 0} 册</span>
          </div>
          <div className="kids-stats-kpi">
            <span className="kids-stats-kpi-lbl">累计听读总时长</span>
            <strong className="kids-stats-kpi-val">{mins} 分钟</strong>
            <span className="kids-stats-kpi-sub">课程 {courseMins} 分 · 活跃 {stats?.activeDaysCount ?? 0} 天</span>
          </div>
          <div className="kids-stats-kpi">
            <span className="kids-stats-kpi-lbl">生词本与复习</span>
            <strong className="kids-stats-kpi-val">{stats?.vocabCount ?? 0} 词</strong>
            <span className="kids-stats-kpi-sub">待复习 {stats?.dueReviewCount ?? 0} 词 · 复习 {stats?.totalReviews ?? 0} 次</span>
          </div>
        </section>

        <section className="kids-stats-split">
          <div className="kids-pane-card">
            <div className="kids-pane-head">
              <strong style={{ fontSize: 14 }}>最近启蒙课程记录</strong>
              <span style={{ fontSize: 11.5, color: 'var(--kids-muted)' }}>{courseRecent.length} 条</span>
            </div>
            <div className="kids-pane-scroll">
              {courseRecent.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--kids-muted)', padding: '16px 0', textAlign: 'center' }}>
                  还没有启蒙课程记录，去首页挑一节课开始吧
                </div>
              ) : (
                courseRecent.map((r) => (
                  <div key={r.lessonId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ minWidth: 0 }}>
                      <Link to={`/courses/${r.mediaId}/lessons/${r.lessonId}`} style={{ fontWeight: 700, fontSize: 13, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {r.bookTitle} · {r.lessonTitle}
                      </Link>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        第 {r.seq} 课 · {r.completed ? '已完成' : '学习中'}
                        {r.bestExamScore !== null && r.bestExamScore !== undefined ? ` · 最高 ${r.bestExamScore} 分` : ''}
                      </div>
                    </div>
                    <Link to={`/courses/${r.mediaId}/lessons/${r.lessonId}`} className="btn-secondary btn-sm" style={{ flexShrink: 0 }}>继续学</Link>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="kids-pane-card">
            <div className="kids-pane-head">
              <div className="kids-sp-modes" role="tablist">
                <button type="button" className={`kids-sp-mode-btn ${rightTab === 'recent' ? 'active' : ''}`} onClick={() => setRightTab('recent')}>
                  最近绘本 ({recent.length})
                </button>
                <button type="button" className={`kids-sp-mode-btn ${rightTab === 'series' ? 'active' : ''}`} onClick={() => setRightTab('series')}>
                  系列进度 ({series.length})
                </button>
              </div>
            </div>
            <div className="kids-pane-scroll">
              {rightTab === 'recent' ? (
                recent.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--kids-muted)', padding: '16px 0', textAlign: 'center' }}>暂无动画精讲阅读记录</div>
                ) : (
                  recent.map((r) => (
                    <div key={r.bookId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ minWidth: 0 }}>
                        <Link to={`/read/${r.bookId}`} style={{ fontWeight: 700, fontSize: 13, display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {r.title}
                        </Link>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {r.seriesTitle} #{r.number} · {r.completed ? '已读完' : `第 ${r.lastPage || 1} 页`}
                        </div>
                      </div>
                      <Link to={`/read/${r.bookId}`} className="btn-secondary btn-sm" style={{ flexShrink: 0 }}>继续读</Link>
                    </div>
                  ))
                )
              ) : (
                series.map((s) => {
                  const pct = s.bookCount ? Math.round((s.completedCount / s.bookCount) * 100) : 0;
                  return (
                    <div key={s.slug} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '4px 0' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <strong>{s.title}</strong>
                        <span style={{ color: 'var(--text-secondary)' }}>{s.completedCount}/{s.bookCount} 册</span>
                      </div>
                      <div className="book-progress" style={{ height: 6, marginTop: 0 }}>
                        <div className="book-progress-bar" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <h1>学习统计</h1>
          <p>跨手机、平板、电脑三端实时同步的启蒙课程、动画精讲与词汇记录</p>
        </div>
      </header>

      <section className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">启蒙课程课时</span>
          <strong className="stat-value">{courseStats?.startedLessons ?? 0}</strong>
          <span className="stat-sub">已完成 {courseStats?.completedLessons ?? 0} 课 · 测验 {courseStats?.examsTaken ?? 0} 次</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">动画精讲已读</span>
          <strong className="stat-value">{stats?.startedBooks ?? 0}</strong>
          <span className="stat-sub">其中已读完 {stats?.completedBooks ?? 0} 册 · 收藏 {stats?.favoriteBooks ?? 0} 册</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">累计听读总时长</span>
          <strong className="stat-value">{mins} 分钟</strong>
          <span className="stat-sub">课程 {courseMins} 分钟 · 活跃 {stats?.activeDaysCount ?? 0} 天</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">生词本与复习</span>
          <strong className="stat-value">{stats?.vocabCount ?? 0} 词</strong>
          <span className="stat-sub">待复习 {stats?.dueReviewCount ?? 0} 词 · 累计复习 {stats?.totalReviews ?? 0} 次</span>
        </div>
      </section>

      {courseStats?.recent?.length > 0 && (
        <section className="panel-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>最近启蒙课程记录</h2>
          {courseStats.recent.map((r) => (
            <div key={r.lessonId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <div>
                <Link to={`/courses/${r.mediaId}/lessons/${r.lessonId}`} style={{ fontWeight: 700, fontSize: 14 }}>
                  {r.bookTitle} · {r.lessonTitle}
                </Link>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  第 {r.seq} 课 · {r.completed ? '已完成' : '学习中'}
                  {r.bestExamScore !== null && r.bestExamScore !== undefined ? ` · 测验最高 ${r.bestExamScore} 分` : ''}
                </div>
              </div>
              <Link to={`/courses/${r.mediaId}/lessons/${r.lessonId}`} className="btn-secondary btn-sm">继续学</Link>
            </div>
          ))}
        </section>
      )}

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
