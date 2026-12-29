import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import CourseImg from '../components/CourseImg';
import { getSavedDailyGoal } from '../components/kids/KidsAvatars';
import { KidsStageIcon } from '../components/kids/KidsStageIcons';

function scoreStars(score) {
  if (score === null || score === undefined) return '';
  const n = Number(score);
  if (n >= 90) return '★★★';
  if (n >= 60) return '★★☆';
  return '★☆☆';
}

export default function Stats() {
  const [stats, setStats] = useState(null);
  const [courseStats, setCourseStats] = useState(null);
  const [dailyTrend, setDailyTrend] = useState([]);
  const [series, setSeries] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rightTab, setRightTab] = useState('recent');

  useEffect(() => {
    let active = true;
    const loadAll = () =>
      Promise.all([
        apiFetch('/api/user/stats'),
        apiFetch('/api/series'),
        apiFetch('/api/user/recent?limit=8'),
      ])
        .then(([st, sr, rc]) => {
          if (!active) return;
          setStats(st.stats);
          setCourseStats(st.courseStats || null);
          setDailyTrend(st.dailyTrend || []);
          setSeries(sr.series || []);
          setRecent(rc.items || []);
        })
        .catch(() => {});
    loadAll().finally(() => {
      if (active) setLoading(false);
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadAll();
    };
    window.addEventListener('focus', loadAll);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', loadAll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (loading) {
    return (
      <div className="kids-loading-inline" role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在翻开宝贝成长手帐…</span>
      </div>
    );
  }

  const dailyGoal = getSavedDailyGoal();
  const mins = Math.round(((stats?.totalDurationSec || 0) + (courseStats?.totalDurationSec || 0)) / 60);
  const weekMins = dailyTrend.reduce((acc, d) => acc + (d.mins || 0), 0);
  const courseRecent = courseStats?.recent || [];
  const peakDayMins = Math.max(...dailyTrend.map((d) => d.mins || 0), 0);
  const chartMax = peakDayMins > 0 ? (peakDayMins <= 2 ? 2.5 : Math.ceil(peakDayMins * 1.24)) : 10;
  const peakRatio = peakDayMins > 0 ? Math.min(0.84, peakDayMins / chartMax) : 0.8;
  const midVal = peakDayMins <= 1 ? (peakDayMins === 1 ? 1 : 5) : (peakDayMins <= 2 ? 1 : Math.round(chartMax / 2));
  const midRatio = Math.min(0.85, Math.max(0.2, midVal / chartMax));
  const midLabel = `${midVal}分`;
  const topLabel = peakDayMins >= 2 ? `${peakDayMins}分` : '';

  const totalStarted = (courseStats?.startedLessons ?? 0) + (stats?.startedBooks ?? 0);
  const badges = [
    { key: 'start', title: '初次启蒙', sub: '开始 1 课/册', pct: totalStarted >= 1 ? 100 : 0, unlocked: totalStarted >= 1, icon: 'badge-sprout' },
    { key: 'streak', title: '坚持小星', sub: '活跃 3 天', pct: Math.min(100, Math.round(((stats?.activeDaysCount ?? 0) / 3) * 100)), unlocked: (stats?.activeDaysCount ?? 0) >= 3, icon: 'badge-flame' },
    { key: 'vocab', title: '词海小将', sub: `${stats?.vocabCount ?? 0}/10 词`, pct: Math.min(100, Math.round(((stats?.vocabCount ?? 0) / 10) * 100)), unlocked: (stats?.vocabCount ?? 0) >= 10, icon: 'badge-gem' },
    { key: 'exam', title: '闯关达人', sub: '测验 60 分+', pct: (courseStats?.examsPassed ?? 0) >= 1 ? 100 : 0, unlocked: (courseStats?.examsPassed ?? 0) >= 1, icon: 'badge-trophy' },
  ];

  const kpis = [
    {
      tone: 'orange',
      icon: 'kpi-book',
      label: '启蒙课程',
      val: `${courseStats?.startedLessons ?? 0}`,
      unit: '课',
      sub: `已完成 ${courseStats?.completedLessons ?? 0} 课 · 闯关 ${courseStats?.examsTaken ?? 0} 次`,
    },
    {
      tone: 'mint',
      icon: 'kpi-video',
      label: '动画精讲',
      val: `${stats?.startedBooks ?? 0}`,
      unit: '册',
      sub: `在读 ${stats?.startedBooks ?? 0} 册 · 读完 ${stats?.completedBooks ?? 0} 册`,
    },
    {
      tone: 'sky',
      icon: 'kpi-clock',
      label: '累计听读',
      val: `${mins}`,
      unit: '分钟',
      sub: `累计 ${stats?.activeDaysCount ?? 0} 天 · 日目标 ${dailyGoal} 分`,
    },
    {
      tone: 'violet',
      icon: 'kpi-vocab',
      label: '生词积累',
      val: `${stats?.vocabCount ?? 0}`,
      unit: '词',
      sub: `待复习 ${stats?.dueReviewCount ?? 0} 词 · 复习 ${stats?.totalReviews ?? 0} 次`,
    },
  ];

  const recentTotal = courseRecent.length + recent.length;

  return (
    <div className="kids-subpage-fit kids-journal-fit">
      <section className="kids-stats-kpis" aria-label="成长概览">
        {kpis.map((k) => (
          <div key={k.label} className={`kids-stats-kpi tone-${k.tone}`}>
            <div className="kids-stats-kpi-top">
              <span className="kids-stats-kpi-ico">
                <KidsStageIcon kind={k.icon} size={20} />
              </span>
              <span className="kids-stats-kpi-lbl">{k.label}</span>
            </div>
            <div className="kids-stats-kpi-num">
              <strong className="kids-stats-kpi-val">{k.val}</strong>
              <span className="kids-stats-kpi-unit">{k.unit}</span>
            </div>
            <span className="kids-stats-kpi-sub">{k.sub}</span>
            <span className="kids-stats-kpi-wm" aria-hidden="true">
              <KidsStageIcon kind={k.icon} size={54} />
            </span>
          </div>
        ))}
      </section>

      <section className="kids-stats-mid">
        <div className="kids-pane-card kids-trend-card">
          <div className="kids-pane-head">
            <strong className="kids-pane-title">近 7 天学习足迹</strong>
            <span className="kids-pane-chip">
              近 7 天 {weekMins} 分 · {peakDayMins > 0 ? `峰值 ${peakDayMins} 分` : '等你打卡'}
            </span>
          </div>
          <div
            className="kids-trend-bars"
            style={{ '--mid-ratio': midRatio, '--top-ratio': peakRatio }}
            aria-label="近7天学习分钟趋势"
          >
            {topLabel && (
              <div className="kids-trend-guide is-top" aria-hidden="true">
                <span className="kids-trend-mid-tag">{topLabel}</span>
                <span className="kids-trend-guide-line" />
              </div>
            )}
            <div className="kids-trend-guide" aria-hidden="true">
              <span className="kids-trend-mid-tag">{midLabel}</span>
              <span className="kids-trend-guide-line" />
            </div>
            {dailyTrend.map((d) => {
              const hPct = d.mins > 0 ? Math.min(82, Math.max(18, Math.round((d.mins / chartMax) * 100))) : 0;
              return (
                <div key={d.date} className={`kids-trend-col ${d.isToday ? 'today' : ''} ${d.mins > 0 ? 'has-val' : ''}`}>
                  <div className="kids-trend-bar-wrap">
                    <div className="kids-trend-track">
                      {hPct > 0 ? (
                        <div className="kids-trend-bar" style={{ height: `${hPct}%` }} />
                      ) : (
                        <span className="kids-trend-zero-dot" aria-hidden="true" />
                      )}
                    </div>
                    {d.mins > 0 && (
                      <span className="kids-trend-val" style={{ bottom: `calc(${hPct}% + 5px)` }}>
                        {d.mins}分
                      </span>
                    )}
                  </div>
                  <span className="kids-trend-lbl">{d.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="kids-pane-card kids-recent-card">
          <div className="kids-pane-head">
            <div className="kids-seg-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={rightTab === 'recent'} className={`kids-seg-tab ${rightTab === 'recent' ? 'active' : ''}`} onClick={() => setRightTab('recent')}>
                最近足迹 ({recentTotal})
              </button>
              <button type="button" role="tab" aria-selected={rightTab === 'series'} className={`kids-seg-tab ${rightTab === 'series' ? 'active' : ''}`} onClick={() => setRightTab('series')}>
                系列进度 ({series.length})
              </button>
            </div>
            <Link to="/courses" className="kids-recent-phone-go">逛绘本馆</Link>
          </div>
          <div className="kids-pane-scroll">
            {rightTab === 'recent' ? (
              recentTotal === 0 ? (
                <div className="kids-stats-empty">
                  <span>还没有学习足迹，快去挑一本喜欢的绘本吧！</span>
                  <Link to="/courses" className="kids-row-cta">去选绘本</Link>
                </div>
              ) : (
                <>
                  {courseRecent.slice(0, 3).map((r) => (
                    <div key={`c-${r.lessonId}`} className="kids-record-row">
                      <Link to={`/courses/${r.mediaId}/lessons/${r.lessonId}`} className="kids-record-thumb">
                        <CourseImg src={r.snapshotUrl} fallbackSrc={r.snapshotFallbackUrl} alt={r.lessonTitle} />
                      </Link>
                      <div className="kids-record-info">
                        <Link to={`/courses/${r.mediaId}/lessons/${r.lessonId}`} className="kids-record-title">
                          {r.bookTitle} · {r.lessonTitle}
                        </Link>
                        <div className="kids-record-meta">
                          <span>启蒙第 {r.seq} 课 · {r.completed ? '已完成' : '学习中'}</span>
                          {r.bestExamScore !== null && r.bestExamScore !== undefined && (
                            <span className="kids-record-stars">
                              {scoreStars(r.bestExamScore)} {r.bestExamScore >= 60 ? `${r.bestExamScore}分` : '再练更棒'}
                            </span>
                          )}
                        </div>
                      </div>
                      <Link to={`/courses/${r.mediaId}/lessons/${r.lessonId}`} className="kids-row-cta">继续学</Link>
                    </div>
                  ))}
                  {recent.slice(0, 3).map((r) => (
                    <div key={`b-${r.bookId}`} className="kids-record-row">
                      <Link to={`/read/${r.bookId}`} className="kids-record-thumb is-book-cover">
                        {r.coverPath ? <img src={`/media/${r.coverPath}`} alt={r.title} /> : <KidsStageIcon kind="kpi-video" size={24} />}
                      </Link>
                      <div className="kids-record-info">
                        <Link to={`/read/${r.bookId}`} className="kids-record-title">动画精讲 · {r.title}</Link>
                        <div className="kids-record-meta">
                          <span>{r.seriesTitle} · 第 {Number(r.number) || r.number} 册</span>
                          <span>{r.completed ? '✓ 已读完' : `第 ${r.lastPage || 1} 页`}</span>
                        </div>
                      </div>
                      <Link to={`/read/${r.bookId}`} className="kids-row-cta">继续读</Link>
                    </div>
                  ))}
                  {recentTotal <= 2 && (
                    <div className="kids-recent-more-row">
                      <div className="kids-recent-more-left">
                        <span className="kids-recent-more-ico" aria-hidden="true">
                          <KidsStageIcon kind="kpi-book" size={24} />
                        </span>
                        <div className="kids-recent-more-copy">
                          <strong>下一本等待点亮</strong>
                          <span>每日目标 {dailyGoal} 分钟 · 去挑一本新绘本吧</span>
                        </div>
                      </div>
                      <Link to="/courses" className="kids-row-cta soft">逛绘本馆</Link>
                    </div>
                  )}
                </>
              )
            ) : (
              series.map((s) => {
                const pct = s.bookCount ? Math.round((s.completedCount / s.bookCount) * 100) : 0;
                return (
                  <div key={s.slug} className="kids-series-prog-row">
                    <div className="kids-series-prog-head">
                      <strong>{s.title}</strong>
                      <span className="kids-pane-chip">{s.completedCount}/{s.bookCount} 册 · {pct}%</span>
                    </div>
                    <div className="kids-series-track">
                      <div className="kids-series-fill" style={{ width: `${Math.max(pct, 3)}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      <section className="kids-badges-strip" aria-label="成长小勋章">
        <div className="kids-pane-head">
          <strong className="kids-pane-title">成长小勋章</strong>
          <span className="kids-pane-chip">已点亮 {badges.filter((b) => b.unlocked).length} / {badges.length}</span>
        </div>
        <div className="kids-badges-grid">
          {badges.map((b) => (
            <div key={b.key} className={`kids-badge-tile ${b.unlocked ? 'unlocked' : ''}`}>
              {b.unlocked && <span className="kids-badge-star" aria-hidden="true">★</span>}
              <span className="kids-badge-ico">
                <KidsStageIcon kind={b.icon} size={32} />
              </span>
              <div className="kids-badge-text">
                <strong>{b.title}</strong>
                <span>{b.unlocked ? '已点亮' : b.sub}</span>
                <div className="kids-badge-slot">
                  {b.unlocked ? (
                    <div className="kids-badge-mini-bar done">
                      <div style={{ width: '100%' }} />
                    </div>
                  ) : b.key === 'exam' ? (
                    <span className="kids-badge-wait-tag">待挑战</span>
                  ) : (
                    <div className="kids-badge-mini-bar">
                      <div style={{ width: `${b.pct}%` }} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
