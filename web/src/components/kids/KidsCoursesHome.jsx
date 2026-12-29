import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import CourseImg from '../CourseImg';
import {
  ArrowRightIcon,
  BookOpenIcon,
} from '../Icons';
import {
  KidsFlashcardArt,
  KidsRewardIcon,
  KidsRingProgress,
  KidsShortcutArt,
  KidsTileIcon,
} from './KidsHomeArt';
import { KidAnimalAvatar, getSavedDailyGoal, getSavedKidAvatar } from './KidsAvatars';
import KidsSearchModal from './KidsSearchModal';

const TOP_SHORTCUTS = [
  { to: '/notebooks', label: '背单词', kind: 'words', bg: 'linear-gradient(145deg,#ffa84c,#f26d21)', lip: '#c84d0e' },
  { to: '/courses?section=dubbing', label: '趣味配音', kind: 'dub', bg: 'linear-gradient(145deg,#ff80a0,#f24872)', lip: '#c52d53' },
  { to: '/courses?section=songs', label: '快乐听', kind: 'listen', bg: 'linear-gradient(145deg,#56b8ff,#2982e8)', lip: '#1a61b8' },
  { to: '/courses?section=intensive-books', label: '动画精讲', kind: 'intensive', bg: 'linear-gradient(145deg,#43d68b,#1aa16b)', lip: '#127a50' },
  { to: '/stats', label: '学习统计', kind: 'stats', bg: 'linear-gradient(145deg,#a78bfa,#7c5ce7)', lip: '#5b3ec0' },
];

function compactHomeTitle(title) {
  const s = String(title || '').trim();
  const map = [
    [/^Super Simple Songs.*/i, 'Simple Songs'],
    [/^碰碰狐.*/, '碰碰狐全集'],
    [/^Sing Along.*/i, '彩虹兔儿歌 1–2'],
    [/^Child's Play.*/i, '洞洞韵文儿歌'],
    [/^Peppa Pig.*/i, '小猪佩奇 S1–S7'],
    [/^Yakka Dee\s*亚克迪.*/i, '亚克迪动画 S1–S5'],
    [/^小鼠波波.*/, '小鼠波波 Maisy'],
    [/^蓝色小考拉.*/, '蓝色小考拉'],
    [/^Little Fox.*/i, 'Little Fox 1–9'],
    [/^趣趣知知鸟.*/, '趣趣知知鸟 S1–S4'],
    [/^数字积木.*/, '数字积木 S1–S7'],
    [/^Little Bear.*/i, 'Little Bear S1–S5'],
    [/^猜猜我有多爱你.*/, '猜猜我有多爱你'],
    [/^神奇校车.*/, '神奇校车全集'],
    [/^海尼曼.*/, '海尼曼 GK–G2'],
    [/^RAZ\s*分级.*/i, 'RAZ 分级 aa–Z2'],
    [/^牛津阅读树.*/, '牛津树 1–9 级'],
    [/^红火箭.*/, '红火箭全套 21 级'],
    [/^学乐小薄本.*/, '学乐小薄本 A–F'],
    [/^廖彩杏.*/, '廖彩杏&吴敏兰'],
    [/^实景科普.*/, '实景科普绘本'],
    [/^I Can Read.*/i, 'I Can Read & 兰登'],
    [/^字母积木.*/, '字母积木&跳跳蛙'],
    [/^牛津自然拼读.*/, '牛津自拼 L1–L5'],
    [/^蒲公英.*/, '蒲公英自拼 1A–6B'],
    [/^解码巩固.*/, '解码巩固三件套'],
    [/^高频词.*/, '高频词双组合'],
    [/^Yakka Dee\s*开口.*/i, 'Yakka Dee 配音'],
    [/^布鲁伊.*/, '布鲁伊亲子配音'],
    [/^Vooks.*/i, 'Vooks 动态绘本'],
    [/^English Sing Sing.*/i, '情景配音合集'],
    [/^剑桥\s*Super Safari.*/i, '剑桥 Super Safari'],
    [/^牛津\s*Show and Tell.*/i, '牛津 Show & Tell'],
    [/^剑桥\s*Kid's Box.*/i, "剑桥 Kid's Box"],
    [/^剑桥\s*Power Up.*/i, '剑桥 Power Up'],
    [/^牛津\s*Oxford Discover.*/i, 'Oxford Discover'],
    [/^爆款桥梁书.*/, '爆款桥梁书精选'],
    [/^神奇树屋.*/, '神奇树屋 & Dog Man'],
    [/^疯狂学校.*/, '疯狂学校 1–5'],
    [/^罗尔德·达尔.*/, '罗尔德·达尔经典'],
    [/^小屁孩日记.*/, '小屁孩日记 1–14'],
    [/^夏洛的网.*/, '夏洛的网 & 讲读'],
    [/^科普进阶.*/, '科普进阶与期刊'],
  ];
  for (const [re, out] of map) {
    if (re.test(s)) return out;
  }
  return s.replace(/\s*（有字幕）/g, '').replace(/\s+/g, ' ').trim();
}

export default function KidsCoursesHome({ overview, intensiveSeries, allCollections }) {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const loadStats = () => {
      apiFetch('/api/user/stats')
        .then((res) => {
          if (active) setStats(res);
        })
        .catch(() => {});
    };
    loadStats();
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadStats();
    };
    window.addEventListener('focus', loadStats);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', loadStats);
      document.removeEventListener('visibilitychange', onVisible);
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

  const baseStats = stats?.stats || {};
  const courseStats = stats?.courseStats || {};
  const activeDays = baseStats.activeDaysCount || 0;
  const lessonsDone = (courseStats.completedLessons || 0) + (baseStats.completedBooks || 0);
  const vocabCount = baseStats.vocabCount || 0;
  const dueReviewCount = baseStats.dueReviewCount || 0;
  const rawName = (user?.displayName || user?.username || '').trim();
  const displayName = !rawName || rawName === '管理员' ? '绘本小读者' : rawName;
  const todayMins = Math.round((todayLoop.totalSec || 0) / 60);
  const listenMins = Math.round((todayLoop.listenSec || 0) / 60);
  const watchMins = Math.round((todayLoop.watchSec || 0) / 60);
  const readMins = Math.round((todayLoop.readSec || 0) / 60);
  const speakPhonicsMins = Math.round(((todayLoop.speakSec || 0) + (todayLoop.phonicsSec || 0)) / 60);
  const latestRecent = recent[0];
  const weekDots = Math.min(7, activeDays);
  const kidAvatar = getSavedKidAvatar();
  const dailyGoal = getSavedDailyGoal();

  return (
    <div className="kids-home">
      <header className="kids-home-top">
        <Link to="/courses" className="kids-brand-pill">
          <img src="/logo-mark.svg" alt="趣听绘本" className="kids-brand-logo" />
          <span className="kids-brand-name">趣听绘本</span>
        </Link>

        <div className="kids-home-goal-chip" aria-hidden="true">
          <span className="kids-goal-spark">☀</span>
          <span>今日启蒙 {todayMins}/{dailyGoal} 分钟</span>
          {activeDays > 0 && <span className="kids-goal-streak">已坚持 {activeDays} 天</span>}
        </div>

        <nav className="kids-top-shortcuts" aria-label="快捷入口">
          {TOP_SHORTCUTS.map(({ to, label, kind, bg }) => (
            <Link key={to} to={to} className="kids-shortcut-item">
              <span className="kids-shortcut-ico" style={{ background: bg }}>
                <KidsShortcutArt kind={kind} />
              </span>
              <span>{label}</span>
            </Link>
          ))}
          <button type="button" className="kids-shortcut-item" onClick={() => setSearchOpen(true)}>
            <span className="kids-shortcut-ico" style={{ background: 'linear-gradient(145deg,#38bdf8,#0284c7)' }}>
              <KidsShortcutArt kind="search" />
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
              <div className="kids-avatar"><KidAnimalAvatar id={kidAvatar} size={46} /></div>
              <div className="kids-profile-meta">
                <div className="kids-profile-name">{displayName}</div>
                <Link to="/settings" className="kids-profile-link">
                  <span>宝贝档案</span>
                  <ArrowRightIcon size={12} />
                </Link>
              </div>
            </div>

            <div className="kids-week-strip" aria-label="本周阅读打卡">
              <span className="kids-week-lbl">本周打卡</span>
              <div className="kids-week-dots">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <span key={d} className={`kids-week-dot ${d <= weekDots ? 'done' : ''}`}>★</span>
                ))}
              </div>
            </div>

            <div className="kids-profile-stats">
              <div className="kids-stat-cell">
                <KidsRewardIcon kind="star" size={20} />
                <span className="kids-stat-val">{activeDays}</span>
                <span className="kids-stat-lbl">坚持天数</span>
              </div>
              <div className="kids-stat-cell">
                <KidsRewardIcon kind="flower" size={20} />
                <span className="kids-stat-val">{lessonsDone}</span>
                <span className="kids-stat-lbl">已学课时</span>
              </div>
              <div className="kids-stat-cell">
                <KidsRewardIcon kind="gem" size={20} />
                <span className="kids-stat-val">{vocabCount}</span>
                <span className="kids-stat-lbl">生词积累</span>
              </div>
            </div>
          </div>

          <div className="kids-quick-grid">
            <Link to="/favorites" className="kids-quick-tile tone-pink">
              <span className="kids-qt-ico"><KidsTileIcon kind="fav" size={20} /></span>
              <span>收藏</span>
            </Link>
            <Link to="/notebooks" className="kids-quick-tile tone-amber">
              <span className="kids-qt-ico"><KidsTileIcon kind="notebook" size={20} /></span>
              <span>生词本</span>
            </Link>
            <Link to="/review" className="kids-quick-tile tone-violet">
              <span className="kids-qt-ico"><KidsTileIcon kind="review" size={20} /></span>
              <span>复习</span>
            </Link>
            <Link to="/settings" className="kids-quick-tile tone-sky">
              <span className="kids-qt-ico"><KidsTileIcon kind="settings" size={20} /></span>
              <span>设置</span>
            </Link>
          </div>
        </aside>

        <section className="kids-ribbon-box" aria-label="今日学习">
          <div className="kids-ribbon">今日学习</div>
          <div className="kids-home-grid">
            <Link to="/courses?section=songs" className="kids-home-card">
              <div className="kids-home-card-media">
                <div className="kids-home-hero-art tone-orange">
                  <KidsRingProgress mins={todayMins} target={dailyGoal} />
                  <span className="kids-hero-sub">今日已学 {todayLoop.lessonsToday} 课</span>
                </div>
              </div>
              <div className="kids-home-card-foot">
                <span className="kids-home-card-title">今日{dailyGoal}分闭环</span>
              </div>
            </Link>

            <Link
              to={latestRecent ? `/courses/${latestRecent.mediaId}/lessons/${latestRecent.lessonId}` : '/courses?section=readers'}
              className="kids-home-card"
            >
              <div className="kids-home-card-media is-top-align">
                {latestRecent ? (
                  <CourseImg src={latestRecent.coverUrl} fallbackSrc={latestRecent.coverFallbackUrl} alt={latestRecent.lessonTitle} />
                ) : (
                  <div className="kids-home-hero-art tone-sky">
                    <BookOpenIcon size={28} />
                    <span className="kids-hero-sub">开启第 1 课</span>
                  </div>
                )}
              </div>
              <div className="kids-home-card-foot">
                <span className="kids-home-card-title">{latestRecent ? latestRecent.lessonTitle : '继续学习'}</span>
                {latestRecent && <span className="kids-home-count accent">继续</span>}
              </div>
            </Link>

            <Link to="/review" className="kids-home-card">
              <div className="kids-home-card-media">
                <div className="kids-home-hero-art tone-violet">
                  <KidsFlashcardArt dueCount={dueReviewCount} />
                  <span className="kids-hero-sub">{dueReviewCount > 0 ? `待复习 ${dueReviewCount} 个词` : '每天记 5 个词'}</span>
                </div>
              </div>
              <div className="kids-home-card-foot">
                <span className="kids-home-card-title">每日单词复习</span>
              </div>
            </Link>

            <Link to="/stats" className="kids-home-card">
              <div className="kids-home-card-media">
                <div className="kids-home-hero-art kids-today-summary">
                  {[
                    { k: '听', val: listenMins, max: 10, cls: 'c-sky' },
                    { k: '看', val: watchMins, max: 8, cls: 'c-pink' },
                    { k: '读', val: readMins, max: 7, cls: 'c-orange' },
                    { k: '说', val: speakPhonicsMins, max: 5, cls: 'c-mint' },
                  ].map((it) => (
                    <div key={it.k} className={`kids-today-pill ${it.cls}`}>
                      <div className="kids-today-pill-top">
                        <span className="kids-today-label"><b className="kids-today-dot" />{it.k}</span>
                        <span className="kids-today-num"><strong>{it.val}</strong>/{it.max}m</span>
                      </div>
                      <div className="kids-today-bar">
                        <i style={{ width: `${Math.min(100, Math.round((it.val / it.max) * 100))}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="kids-home-card-foot">
                <span className="kids-home-card-title">今日学习情况</span>
              </div>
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
                  const makeTall = (items.length === 3 && idx === 0) || (items.length === 5 && idx === 4);
                  return (
                    <Link key={c.slug} to={target} className={`kids-home-card ${makeTall ? 'tall' : ''}`}>
                      <div className="kids-home-card-media">
                        <CourseImg src={c.coverUrl} fallbackSrc={c.coverFallbackUrl} alt={c.title} />
                      </div>
                      <div className="kids-home-card-foot">
                        <span className="kids-home-card-title">{compactHomeTitle(c.title)}</span>
                        <span className="kids-home-count">
                          {c.bookCount > 1 ? `${c.bookCount}册` : `${c.lessonCount}课`}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
              <Link to={`/courses?section=${encodeURIComponent(sec.slug)}`} className="kids-view-all-strip" aria-label={`查看全部${sec.title}`}>
                <span className="kids-view-all-label">查看全部</span>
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
                  </div>
                  <div className="kids-home-card-foot">
                    <span className="kids-home-card-title">{s.title}</span>
                    <span className="kids-home-count">{s.bookCount}册</span>
                  </div>
                </Link>
              ))}
            </div>
            <Link to="/courses?section=intensive-books" className="kids-view-all-strip" aria-label="查看全部动画精讲">
              <span className="kids-view-all-label">查看全部</span>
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
