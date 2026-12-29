import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../../api/client';
import CourseImg from '../CourseImg';
import { ArrowLeftIcon, ArrowRightIcon, HeartIcon, SearchIcon } from '../Icons';
import { KidsStageIcon } from './KidsStageIcons';
import KidsSearchModal from './KidsSearchModal';

const NAV_DOT_COLORS = ['#f59e0b', '#fb7185', '#38bdf8', '#34d399', '#a78bfa', '#f97316', '#2dd4bf', '#60a5fa'];

function shortShelfLabel(title) {
  const s = String(title || '').trim();
  const rules = [
    [/^海尼曼.*/, '海尼曼 GK–G1'],
    [/^RAZ\s*分级.*/, 'RAZ 分级 aa–E'],
    [/^牛津阅读树.*/, '牛津树 1–3级'],
    [/^红火箭.*/, '红火箭分级'],
    [/^学乐小薄本.*/, '学乐小薄本'],
    [/^廖彩杏.*/, '廖彩杏&吴敏兰'],
    [/^低龄实景科普.*/, '低龄科普绘本'],
    [/^大班自主阅读.*/, '自主阅读过渡'],
    [/^字母积木.*/, '字母积木&跳跳蛙'],
    [/^牛津自然拼读.*/, '牛津自拼 L1–5'],
    [/^蒲公英.*/, '蒲公英自拼'],
    [/^解码巩固.*/, '解码巩固三件套'],
    [/^高频词.*/, '高频词双组合'],
    [/^碰碰狐.*/, '碰碰狐主题包'],
    [/^Sing Along.*/, '彩虹兔儿歌'],
    [/^Child's Play.*/, '洞洞韵文儿歌'],
    [/^Peppa Pig.*/, '小猪佩奇 S1–4'],
    [/^Yakka Dee\s*亚克迪.*/, '亚克迪动画'],
    [/^Yakka Dee\s*开口.*/, 'Yakka Dee配音'],
    [/^小鼠波波.*/, '小鼠波波 Maisy'],
    [/^蓝色小考拉.*/, '蓝色小考拉'],
    [/^Little Fox.*/, 'Little Fox 1'],
    [/^布鲁伊.*/, '布鲁伊 Bluey'],
    [/^Vooks.*/, 'Vooks 动态绘本'],
    [/^English Sing Sing.*/, '情景配音合集'],
    [/^剑桥\s*Super Safari.*/, '剑桥 Super Safari'],
    [/^牛津\s*Show and Tell.*/, '牛津 Show&Tell'],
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
  return String(title || '')
    .replace(/([\u4e00-\u9fa5])(DD|GK|G1|G2|L\d)\b/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function getFriendlyBookDesc(book, idx) {
  const title = String(book.title || '');
  if (/海尼曼\s*GK/i.test(title)) {
    return '高频生活句型滚雪球复现，看图点读轻松开口。';
  }
  if (/海尼曼\s*G1/i.test(title)) {
    return '进阶故事表达与常用动词，稳步迈向自主阅读。';
  }
  const raw = String(book.promo || '')
    .replace(/[，,。.]?\s*仅\s*[\d.]+\s*(GB|MB|TB)[^。！!]*[。！!]?/gi, '。')
    .trim();
  if (raw && !/(GB|MB|TB|网盘|打包)/i.test(raw)) return raw;
  return idx % 2 === 0
    ? '高清插画逐句点读配合趣味跟读，每天 10 分钟磨出地道语感。'
    : '围绕趣味主题循序进阶，搭配词卡与互动练习巩固听说能力。';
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
            cornerTag: b.examCount > 0 ? '可测评' : b.pointReadCount > 0 ? '可点读' : b.dubbingCount > 0 ? '可配音' : `${b.lessonCount}课`,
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
  const isHeroFew = !isIntensive && visibleBooks.length > 0 && visibleBooks.length <= 2;
  const isThreeColGrid = !isIntensive && visibleBooks.length > 4 && visibleBooks.length <= 9 && visibleBooks.length % 3 === 0;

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
          <strong>{navItems.length} 套精选系列</strong>
          <span>点选左侧自由切换</span>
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
          ) : isHeroFew ? (
            <div className="kids-shelf-hero-grid">
              {visibleBooks.map((b, i) => (
                <Link key={b.key} to={b.to} state={b.state} className={`kids-hero-book-card ${i % 2 === 1 ? 'alt' : ''}`}>
                  <div className="kids-hero-book-cover">
                    <CourseImg src={b.coverUrl} fallbackSrc={b.coverFallbackUrl} alt={b.title} />
                  </div>
                  <div className="kids-hero-book-info">
                    <div className="kids-hero-top-group">
                      <div className="kids-hero-title-row">
                        <h2 className="kids-hero-book-title">{normalizeBookTitle(b.title)}</h2>
                        <span className="kids-hero-level-chip">Level {i + 1}</span>
                      </div>
                      <div className="kids-hero-tags">
                        {b.lessonCount > 0 && <span className="kids-hero-tag">{b.lessonCount} 课</span>}
                        {b.hasPointRead && <span className="kids-hero-tag warm">点读</span>}
                        {b.hasExam && <span className="kids-hero-tag mint">测评</span>}
                        {b.hasDubbing && <span className="kids-hero-tag pink">配音</span>}
                      </div>
                    </div>
                    <p className="kids-hero-desc">{getFriendlyBookDesc(b, i)}</p>
                    <span className="kids-hero-cta">
                      <span>进入学习</span>
                      <ArrowRightIcon size={15} />
                    </span>
                  </div>
                  <div className="kids-hero-side-card" aria-hidden="true">
                    <div className="kids-hero-side-ring">
                      <strong>{b.lessonCount || 0}</strong>
                      <span>节绘本</span>
                    </div>
                    <span className="kids-hero-side-tip">{i === 0 ? '零基础推荐' : '进阶巩固'}</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className={`kids-shelf-grid ${isThreeColGrid ? 'cols-3' : ''}`}>
              {visibleBooks.map((b) => (
                <Link key={b.key} to={b.to} state={b.state} className="kids-book-tile">
                  <div className="kids-book-cover-box">
                    <CourseImg src={b.coverUrl} fallbackSrc={b.coverFallbackUrl} alt={b.title} />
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
