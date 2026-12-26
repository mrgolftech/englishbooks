import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../../api/client';
import CourseImg from '../CourseImg';
import { ArrowLeftIcon, SearchIcon } from '../Icons';
import KidsSearchModal from './KidsSearchModal';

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

  return (
    <div className="kids-shelf-page">
      <aside className="kids-shelf-left" aria-label="系列分类">
        <button type="button" className="kids-shelf-back" onClick={() => navigate('/courses')}>
          <ArrowLeftIcon size={20} />
          <span>返回</span>
        </button>
        <nav className="kids-shelf-nav">
          {navItems.map((it) => (
            <button
              key={it.slug}
              type="button"
              className={`kids-shelf-nav-item ${it.slug === activeSlug ? 'active' : ''}`}
              onClick={() => onSelectCol(it.slug)}
              title={it.title}
            >
              {it.title}
            </button>
          ))}
        </nav>
      </aside>

      <section className="kids-shelf-right">
        <header className="kids-shelf-head">
          <h1 className="kids-shelf-title">{activeTitle}</h1>
          <div className="kids-pill-actions">
            <button type="button" className="kids-pill-btn" onClick={() => setSearchOpen(true)}>
              <SearchIcon size={16} />
              <span>搜索</span>
            </button>
            <button
              type="button"
              className={`kids-pill-btn ${onlyFav ? 'active' : ''}`}
              onClick={() => setOnlyFav((v) => !v)}
            >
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
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--kids-muted)' }}>
              {onlyFav ? '该系列下暂无收藏教材' : '暂无教材'}
            </div>
          ) : (
            <div className="kids-shelf-grid">
              {visibleBooks.map((b) => (
                <Link key={b.key} to={b.to} state={b.state} className="kids-book-tile">
                  <div className="kids-book-cover-box">
                    <CourseImg src={b.coverUrl} fallbackSrc={b.coverFallbackUrl} alt={b.title} />
                    {b.cornerTag && <span className="kids-corner-tag">{b.cornerTag}</span>}
                  </div>
                  <h3 className="kids-book-tile-title">{b.title}</h3>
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
