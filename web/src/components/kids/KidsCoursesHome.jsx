import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import CourseImg from '../CourseImg';
import {
  ArrowRightIcon,
  BookmarkIcon,
  BookOpenIcon,
  ChartIcon,
  HeartIcon,
  MicIcon,
  MusicIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  SparklesIcon,
} from '../Icons';
import KidsSearchModal from './KidsSearchModal';

const TOP_SHORTCUTS = [
  { to: '/notebooks', label: '背单词', bg: 'linear-gradient(135deg,#ff9f43,#ff6b6b)', Icon: BookmarkIcon },
  { to: '/courses?section=dubbing', label: '趣味配音', bg: 'linear-gradient(135deg,#ff7597,#ff4d7d)', Icon: MicIcon },
  { to: '/courses?section=songs', label: '快乐听', bg: 'linear-gradient(135deg,#48b1ff,#1e78ff)', Icon: MusicIcon },
  { to: '/courses?section=intensive-books', label: '动画精讲', bg: 'linear-gradient(135deg,#2ed573,#17a673)', Icon: BookOpenIcon },
  { to: '/stats', label: '学习统计', bg: 'linear-gradient(135deg,#9b72ff,#6c5ce7)', Icon: ChartIcon },
];

export default function KidsCoursesHome({ overview, intensiveSeries, allCollections }) {
  const { user, isAdmin } = useAuth();
  const [stats, setStats] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch('/api/user/stats')
      .then((res) => {
        if (active) setStats(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const sections = overview?.sections || [];
  const recent = overview?.recent || [];
  const todayLoop = overview?.todayLoop || { totalSec: 0, lessonsToday: 0 };

  const collectionsBySection = useMemo(() => {
    const map = new Map();
    for (const c of allCollections || []) {
      const arr = map.get(c.sectionSlug) || [];
      arr.push(c);
      map.set(c.sectionSlug, arr);
    }
    return map;
  }, [allCollections]);

  const activeDays = stats?.activeDaysCount || 0;
  const lessonsDone = (stats?.courseStats?.completedLessons || 0) + (stats?.completedBooksCount || 0);
  const vocabCount = stats?.vocabCount || 0;
  const dueReviewCount = stats?.dueReviewCount || 0;
  const displayName = user?.displayName || user?.username || '小朋友';
  const todayMins = Math.round((todayLoop.totalSec || 0) / 60);
  const listenMins = Math.round((todayLoop.listenSec || 0) / 60);
  const watchMins = Math.round((todayLoop.watchSec || 0) / 60);
  const readMins = Math.round((todayLoop.readSec || 0) / 60);
  const speakPhonicsMins = Math.round(((todayLoop.speakSec || 0) + (todayLoop.phonicsSec || 0)) / 60);
  const latestRecent = recent[0];

  return (
    <div className="kids-home">
      <header className="kids-home-top">
        <Link to="/courses" className="kids-brand-pill">
          <img src="/logo-mark.svg" alt="趣听绘本" className="kids-brand-logo" />
          <span className="kids-brand-name" style={{ fontSize: 17 }}>趣听绘本</span>
        </Link>

        <nav className="kids-top-shortcuts" aria-label="快捷入口">
          {TOP_SHORTCUTS.map(({ to, label, bg, Icon }) => (
            <Link key={to} to={to} className="kids-shortcut-item">
              <span className="kids-shortcut-ico" style={{ background: bg }}>
                <Icon size={17} />
              </span>
              <span>{label}</span>
            </Link>
          ))}
          <button type="button" className="kids-shortcut-item" onClick={() => setSearchOpen(true)}>
            <span className="kids-shortcut-ico" style={{ background: 'linear-gradient(135deg,#38bdf8,#0284c7)' }}>
              <SearchIcon size={17} />
            </span>
            <span>搜索</span>
          </button>
        </nav>
      </header>

      <main
        className="kids-gallery"
        aria-label="横向学习画廊"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
          }
        }}
      >
        <aside className="kids-profile-col">
          <div className="kids-profile-card">
            <div className="kids-profile-head">
              <div className="kids-avatar" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {displayName}
                </div>
                <Link to="/settings" className="kids-profile-link">
                  <span>个人中心</span>
                  <ArrowRightIcon size={12} />
                </Link>
              </div>
            </div>
            <div className="kids-profile-stats">
              <div className="kids-stat-cell">
                <span className="kids-stat-val" style={{ color: '#f59e0b' }}>★ {activeDays}</span>
                <span className="kids-stat-lbl">坚持天数</span>
              </div>
              <div className="kids-stat-cell">
                <span className="kids-stat-val" style={{ color: '#ff6b6b' }}>✿ {lessonsDone}</span>
                <span className="kids-stat-lbl">已学课时</span>
              </div>
              <div className="kids-stat-cell">
                <span className="kids-stat-val" style={{ color: 'var(--kids-blue)' }}>◆ {vocabCount}</span>
                <span className="kids-stat-lbl">生词积累</span>
              </div>
            </div>
          </div>

          <div className="kids-quick-grid">
            <Link to="/favorites" className="kids-quick-tile">
              <HeartIcon size={16} filled />
              <span>收藏</span>
            </Link>
            <Link to="/notebooks" className="kids-quick-tile">
              <BookmarkIcon size={16} />
              <span>生词本</span>
            </Link>
            <Link to="/settings" className="kids-quick-tile">
              <SettingsIcon size={16} />
              <span>设置</span>
            </Link>
            <Link to={isAdmin ? '/admin' : '/review'} className="kids-quick-tile">
              {isAdmin ? <ShieldIcon size={16} /> : <SparklesIcon size={16} />}
              <span>{isAdmin ? '后台' : '复习'}</span>
            </Link>
          </div>
        </aside>

        <section className="kids-ribbon-box" aria-label="今日学习">
          <div className="kids-ribbon">今日学习</div>
          <div className="kids-home-grid">
            <Link to="/courses?section=songs" className="kids-home-card">
              <div className="kids-home-card-media">
                <div className="kids-home-hero-art" style={{ background: 'linear-gradient(135deg,#ff9f43,#ff6b6b)' }}>
                  <strong style={{ fontSize: 22 }}>{todayMins}/30m</strong>
                  <span style={{ fontSize: 11, opacity: 0.92 }}>今日已学 {todayLoop.lessonsToday} 课</span>
                </div>
              </div>
              <div className="kids-home-card-title">今日30分闭环</div>
            </Link>

            <Link
              to={latestRecent ? `/courses/${latestRecent.mediaId}/lessons/${latestRecent.lessonId}` : '/courses?section=readers'}
              className="kids-home-card"
            >
              <div className="kids-home-card-media">
                {latestRecent ? (
                  <>
                    <CourseImg src={latestRecent.coverUrl} fallbackSrc={latestRecent.coverFallbackUrl} alt={latestRecent.lessonTitle} />
                    <span className="kids-home-card-badge">上次学到</span>
                  </>
                ) : (
                  <div className="kids-home-hero-art" style={{ background: 'linear-gradient(135deg,#48b1ff,#1e78ff)' }}>
                    <BookOpenIcon size={26} />
                    <span style={{ fontSize: 11 }}>开启第 1 课</span>
                  </div>
                )}
              </div>
              <div className="kids-home-card-title">{latestRecent ? latestRecent.lessonTitle : '继续学习'}</div>
            </Link>

            <Link to="/review" className="kids-home-card">
              <div className="kids-home-card-media">
                <div className="kids-home-hero-art" style={{ background: 'linear-gradient(135deg,#9b72ff,#6c5ce7)' }}>
                  <SparklesIcon size={24} />
                  <span style={{ fontSize: 11 }}>{dueReviewCount > 0 ? `待复习 ${dueReviewCount} 词` : 'SM-2 遗忘曲线'}</span>
                </div>
              </div>
              <div className="kids-home-card-title">每日单词复习</div>
            </Link>

            <Link to="/stats" className="kids-home-card">
              <div className="kids-home-card-media">
                <div className="kids-home-hero-art kids-today-summary" style={{ background: 'linear-gradient(135deg,#2ed573,#17a673)' }}>
                  <div className="kids-today-mini-grid">
                    <span>听 {listenMins}m</span>
                    <span>看 {watchMins}m</span>
                    <span>读 {readMins}m</span>
                    <span>说拼 {speakPhonicsMins}m</span>
                  </div>
                </div>
              </div>
              <div className="kids-home-card-title">今日学习情况</div>
            </Link>
          </div>
        </section>

        {sections.map((sec) => {
          const items = (collectionsBySection.get(sec.slug) || []).slice(0, 6);
          if (!items.length) return null;
          return (
            <section key={sec.slug} className="kids-ribbon-box" aria-label={sec.title}>
              <div className="kids-ribbon">{sec.title}</div>
              <div className="kids-home-grid">
                {items.map((c, idx) => {
                  const target = c.singleMediaId
                    ? `/courses/${c.singleMediaId}`
                    : `/courses?section=${encodeURIComponent(sec.slug)}&col=${encodeURIComponent(c.slug)}`;
                  const makeTall = items.length === 3 && idx === 0;
                  return (
                    <Link key={c.slug} to={target} className={`kids-home-card ${makeTall ? 'tall' : ''}`}>
                      <div className="kids-home-card-media">
                        <CourseImg src={c.coverUrl} fallbackSrc={c.coverFallbackUrl} alt={c.title} />
                        <span className="kids-home-card-badge">
                          {c.bookCount > 1 ? `${c.bookCount} 册` : `${c.lessonCount} 课`}
                        </span>
                      </div>
                      <div className="kids-home-card-title">{c.title}</div>
                    </Link>
                  );
                })}
              </div>
              <Link to={`/courses?section=${encodeURIComponent(sec.slug)}`} className="kids-view-all-strip" aria-label={`查看全部${sec.title}`}>
                <span>查看全部</span>
                <span className="kids-view-all-dot">
                  <ArrowRightIcon size={13} />
                </span>
              </Link>
            </section>
          );
        })}

        {intensiveSeries.length > 0 && (
          <section className="kids-ribbon-box" aria-label="动画精讲">
            <div className="kids-ribbon">动画精讲</div>
            <div className="kids-home-grid">
              {intensiveSeries.map((s) => (
                <Link
                  key={s.slug}
                  to={`/courses?section=intensive-books&col=${encodeURIComponent(s.slug)}`}
                  className="kids-home-card"
                >
                  <div className="kids-home-card-media">
                    <CourseImg src={mediaUrl(s.coverPath)} alt={s.title} />
                    <span className="kids-home-card-badge">{s.bookCount} 册</span>
                  </div>
                  <div className="kids-home-card-title">{s.title}</div>
                </Link>
              ))}
            </div>
            <Link to="/courses?section=intensive-books" className="kids-view-all-strip" aria-label="查看全部动画精讲">
              <span>查看全部</span>
              <span className="kids-view-all-dot">
                <ArrowRightIcon size={13} />
              </span>
            </Link>
          </section>
        )}
      </main>

      <KidsSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
