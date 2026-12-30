import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../../api/client';
import CourseImg from '../CourseImg';
import { cleanBookTitle } from '../../lib/kidText';
import { ArrowLeftIcon, HeartIcon, SearchIcon } from '../Icons';
import { KidsStageIcon } from './KidsStageIcons';
import KidsSearchModal from './KidsSearchModal';
import '../../styles/kids/shelf.css';

const NAV_DOT_COLORS = ['#f59e0b', '#fb7185', '#38bdf8', '#34d399', '#a78bfa', '#f97316', '#2dd4bf', '#60a5fa'];

function shortShelfLabel(title) {
  const s = String(title || '').trim();
  const rules = [
    [/^海尼曼.*/, '海尼曼 GK–G2'],
    [/^RAZ\s*分级.*/, 'RAZ aa–Z2'],
    [/^牛津阅读树.*/, '牛津树 1–9级'],
    [/^红火箭.*/, '红火箭 21级'],
    [/^学乐小薄本.*/, '学乐小薄本'],
    [/^廖彩杏.*/, '廖彩杏&吴敏兰'],
    [/^实景科普.*/, '实景科普绘本'],
    [/^I Can Read.*/i, 'I Can Read'],
    [/^字母积木.*/, '字母积木&跳跳蛙'],
    [/^牛津自然拼读.*/, '牛津自拼 L1–5'],
    [/^蒲公英.*/, '蒲公英 1A–6B'],
    [/^解码巩固.*/, '解码巩固三件套'],
    [/^高频词.*/, '高频词双组合'],
    [/^Super Simple Songs$/i, 'Simple Songs'],
    [/^碰碰狐.*/, '碰碰狐全集'],
    [/^Sing Along.*/, '彩虹兔儿歌'],
    [/^Child's Play.*/, '洞洞韵文儿歌'],
    [/^Peppa Pig.*/, '小猪佩奇 S1–7'],
    [/^Yakka Dee\s*亚克迪.*/, '亚克迪 S1–5'],
    [/^Yakka Dee\s*开口.*/, 'Yakka 配音'],
    [/^小鼠波波.*/, '小鼠波波'],
    [/^蓝色小考拉.*/, '蓝色小考拉'],
    [/^Little Fox.*/, 'Little Fox 1–9'],
    [/^趣趣知知鸟.*/, '趣趣知知鸟'],
    [/^数字积木.*/, '数字积木 S1–7'],
    [/^Little Bear.*/i, 'Little Bear'],
    [/^猜猜我有多爱你.*/, '猜猜我有多爱你'],
    [/^神奇校车.*/, '神奇校车全集'],
    [/^布鲁伊.*/, '布鲁伊 Bluey'],
    [/^Vooks.*/, 'Vooks 动态绘本'],
    [/^English Sing Sing.*/, '情景配音合集'],
    [/^剑桥\s*Super Safari.*/, 'Super Safari'],
    [/^牛津\s*Show and Tell.*/, 'Show & Tell'],
    [/^剑桥\s*Kid's Box.*/i, "Kid's Box"],
    [/^剑桥\s*Power Up.*/i, 'Power Up'],
    [/^牛津\s*Oxford Discover.*/i, 'Oxford Discover'],
    [/^爆款桥梁书.*/, '爆款桥梁书'],
    [/^神奇树屋.*/, '神奇树屋&狗人'],
    [/^疯狂学校.*/, '疯狂学校 1–5'],
    [/^罗尔德·达尔.*/, '达尔经典文学'],
    [/^小屁孩日记.*/, '小屁孩日记'],
    [/^夏洛的网.*/, '夏洛的网'],
    [/^科普进阶.*/, '科普进阶&期刊'],
    [/^Bird and Kip$/i, 'Bird and Kip'],
    [/^Sam and Lucky$/i, 'Sam & Lucky'],
    [/^The Big Green Forest$/i, 'Green Forest'],
    [/^The Tale of Peter Rabbit$/i, 'Peter Rabbit'],
    [/^Wacky Ricky$/i, 'Wacky Ricky'],
    [/^Space Patrol$/i, 'Space Patrol'],
  ];
  for (const [re, label] of rules) {
    if (re.test(s)) return label;
  }
  return s.length > 12 ? `${s.slice(0, 11)}…` : s;
}

function normalizeBookTitle(title) {
  return cleanBookTitle(title);
}

export default function KidsCategoryShelf({
  sectionSlug,
  initialColSlug = '',
  allCollections = [],
  intensiveSeries = [],
  onSelectCol,
}) {
  const navigate = useNavigate();
  const isIntensive = sectionSlug === 'intensive-books';

  const navItems = useMemo(() => {
    if (isIntensive) {
      return intensiveSeries.map((s) => ({ slug: s.slug, title: s.title }));
    }
    return allCollections
      .filter((c) => !sectionSlug || sectionSlug === 'all' || c.sectionSlug === sectionSlug)
      .map((c) => ({ slug: c.slug, title: c.title }));
  }, [isIntensive, intensiveSeries, allCollections, sectionSlug]);

  const activeSlug = useMemo(() => {
    if (initialColSlug && navItems.some((it) => it.slug === initialColSlug)) return initialColSlug;
    return navItems[0]?.slug || '';
  }, [initialColSlug, navItems]);

  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [onlyFav, setOnlyFav] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (!activeSlug) {
      setBooks([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    if (isIntensive) {
      const qs = new URLSearchParams({ series: activeSlug, limit: '100' });
      if (onlyFav) qs.set('status', 'favorite');
      apiFetch(`/api/books?${qs.toString()}`)
        .then((res) => {
          if (!active) return;
          setBooks(
            (res.items || []).map((b) => ({
              key: b.id,
              to: `/read/${b.id}`,
              state: { backTo: `/courses?section=intensive-books&col=${encodeURIComponent(activeSlug)}` },
              title: `#${b.number} ${b.title}`,
              coverUrl: mediaUrl(b.coverPath),
              coverFallbackUrl: '',
              cornerTag: b.hasLearning ? '精讲' : '双音轨',
              isFavorite: Boolean(b.isFavorite),
            }))
          );
        })
        .catch(() => {
          if (active) setBooks([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      apiFetch(`/api/courses/collections/${encodeURIComponent(activeSlug)}`)
        .then((res) => {
          if (!active) return;
          const list = (res.books || []).map((b) => ({
            key: b.mediaId,
            to: `/courses/${b.mediaId}`,
            title: b.title,
            coverUrl: b.coverUrl,
            coverFallbackUrl: b.coverFallbackUrl,
            lessonCount: b.lessonCount || 0,
            hasPointRead: (b.pointReadCount || 0) > 0,
            hasExam: (b.examCount || 0) > 0,
            hasDubbing: (b.dubbingCount || 0) > 0,
            promo: b.promoHighlight || '',
            cornerTag: b.examCount > 0 ? '可测评' : b.pointReadCount > 0 ? '可点读' : b.dubbingCount > 0 ? '可配音' : '',
            isFavorite: Boolean(b.isFavorite),
          }));
          setBooks(list);
        })
        .catch(() => {
          if (active) setBooks([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [activeSlug, isIntensive, onlyFav]);

  const visibleBooks = useMemo(
    () => (onlyFav && !isIntensive ? books.filter((b) => b.isFavorite) : books),
    [books, onlyFav, isIntensive]
  );
  const activeTitle = navItems.find((it) => it.slug === activeSlug)?.title || '全部课程';
  const totalLessons = visibleBooks.reduce((acc, b) => acc + (b.lessonCount || 0), 0);

  return (
    <div className="kids-shelf-page">
      <aside className="kids-shelf-left" aria-label="系列分类">
        <button type="button" className="kids-shelf-back" onClick={() => navigate('/courses')}>
          <span className="kids-back-circle"><ArrowLeftIcon size={17} /></span>
          <span>返回</span>
        </button>
        <nav className="kids-shelf-nav">
          {navItems.map((it, idx) => (
            <button
              key={it.slug}
              type="button"
              className={`kids-shelf-nav-item ${it.slug === activeSlug ? 'active' : ''}`}
              onClick={() => onSelectCol(it.slug)}
              title={it.title}
            >
              <span
                className="kids-nav-dot"
                style={{ background: it.slug === activeSlug ? '#fff' : NAV_DOT_COLORS[idx % NAV_DOT_COLORS.length] }}
                aria-hidden="true"
              />
              <span className="kids-nav-text">{shortShelfLabel(it.title)}</span>
            </button>
          ))}
        </nav>
        <div className="kids-shelf-left-foot">
          <strong>共 {navItems.length} 套精选系列</strong>
        </div>
      </aside>

      <section className="kids-shelf-right">
        <header className="kids-shelf-head">
          <div className="kids-shelf-title-wrap">
            <h1 className="kids-shelf-title">{activeTitle}</h1>
            {!loading && visibleBooks.length > 0 && (
              <span className="kids-shelf-sub">
                共 {visibleBooks.length} 册{totalLessons > 0 ? ` · ${totalLessons} 课` : ''}
              </span>
            )}
          </div>
          <div className="kids-pill-actions">
            {isIntensive && visibleBooks.length > 0 && (
              <Link
                to={`/read/${visibleBooks[0].key}?mode=audio&autoplay=1&track=anim`}
                state={visibleBooks[0].state}
                className="kids-pill-btn tone-audio"
              >
                <span className="kids-pill-ico"><KidsStageIcon kind="audio" size={14} /></span>
                <span>快乐听</span>
              </Link>
            )}
            <button type="button" className="kids-pill-btn tone-search" onClick={() => setSearchOpen(true)}>
              <span className="kids-pill-ico"><SearchIcon size={15} /></span>
              <span>搜索</span>
            </button>
            <button
              type="button"
              className={`kids-pill-btn tone-fav ${onlyFav ? 'active' : ''}`}
              onClick={() => setOnlyFav((v) => !v)}
            >
              <span className="kids-pill-ico"><HeartIcon size={15} filled /></span>
              <span>收藏</span>
            </button>
          </div>
        </header>

        <div className="kids-shelf-grid-wrap">
          {loading ? (
            <div className="kids-loading-inline" role="status" aria-live="polite">
              <span className="lr-spinner" aria-hidden="true" />
              <span>正在加载教材…</span>
            </div>
          ) : !visibleBooks.length ? (
            <div className="kids-shelf-empty">
              {onlyFav ? '该系列下暂无收藏教材' : '暂无教材'}
            </div>
          ) : (
            <div className="kids-shelf-grid">
              {visibleBooks.map((b, idx) => (
                <Link key={b.key} to={b.to} state={b.state} className="kids-book-tile">
                  <div className="kids-book-cover-box">
                    <CourseImg
                      src={b.coverUrl}
                      fallbackSrc={b.coverFallbackUrl}
                      alt={b.title}
                      loading={idx < 10 ? 'eager' : 'lazy'}
                    />
                  </div>
                  <div className="kids-book-tile-meta">
                    <h3 className="kids-book-tile-title">{normalizeBookTitle(b.title)}</h3>
                    <div className="kids-book-tile-subrow">
                      {b.lessonCount > 0 && <span className="kids-book-tile-sub">{b.lessonCount} 课</span>}
                      {b.cornerTag && <span className="kids-book-tile-tag">{b.cornerTag}</span>}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <KidsSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        initialScope={isIntensive ? 'book' : 'lesson'}
      />
    </div>
  );
}
