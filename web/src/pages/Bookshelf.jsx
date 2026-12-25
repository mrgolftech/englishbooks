import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import BookCard from '../components/BookCard';
import { CloseIcon, SearchIcon } from '../components/Icons';
import { consumeShelfPosition, saveShelfPosition } from '../utils/shelfPosition';
import './Bookshelf.css';

const SCOPE_OPTIONS = [
  { value: 'all', label: '全部', placeholder: '搜索书名、编号或中英文台词...' },
  { value: 'title', label: '书名', placeholder: '输入绘本标题或主题...' },
  { value: 'number', label: '编号', placeholder: '输入编号，如 5 或 005...' },
  { value: 'text', label: '台词', placeholder: '输入中英文台词，如 vroom / 下雪...' },
];

const STATUS_OPTIONS = [
  { value: 'all', label: '全部状态' },
  { value: 'unread', label: '未读' },
  { value: 'reading', label: '在读' },
  { value: 'completed', label: '已读完' },
  { value: 'favorite', label: '已收藏' },
];

export default function Bookshelf() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const series = searchParams.get('series') || 'all';
  const status = searchParams.get('status') || 'all';
  const rawScope = searchParams.get('scope') || 'all';
  const scope = SCOPE_OPTIONS.some((o) => o.value === rawScope) ? rawScope : 'all';
  const q = searchParams.get('q') || '';
  const page = Math.max(1, Number(searchParams.get('page') || 1) || 1);
  const currentScopeMeta = SCOPE_OPTIONS.find((o) => o.value === scope) || SCOPE_OPTIONS[0];

  const [searchInput, setSearchInput] = useState(q);
  const [seriesList, setSeriesList] = useState([]);
  const [recentList, setRecentList] = useState([]);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [booksData, setBooksData] = useState({ items: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const backToUrl = `/books${location.search}`;
  const handleBeforeOpenBook = useCallback(
    (bookOrId) => {
      const id = typeof bookOrId === 'string' ? bookOrId : bookOrId?.id || '';
      const bar = document.querySelector('.series-bar');
      saveShelfPosition({
        pathname: '/books',
        search: location.search,
        scrollY: window.scrollY,
        seriesScrollLeft: bar ? bar.scrollLeft : 0,
        bookId: id,
      });
    },
    [location.search]
  );

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const updateQuery = useCallback(
    (patch) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (!v || v === 'all' || (k === 'page' && Number(v) <= 1)) next.delete(k);
        else next.set(k, String(v));
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== q) {
        updateQuery({ q: searchInput.trim(), page: 1 });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, q, updateQuery]);

  useEffect(() => {
    let active = true;
    Promise.all([apiFetch('/api/series'), apiFetch('/api/user/recent?limit=3')])
      .then(([sRes, rRes]) => {
        if (!active) return;
        setSeriesList(sRes.series || []);
        setRecentList(rRes.items || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setMetaLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ series, status, scope, q, page: String(page), limit: '24' });
    apiFetch(`/api/books?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setBooksData({
          items: res.items || [],
          total: res.total || 0,
          totalPages: Math.max(1, res.totalPages || 1),
        });
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载书架失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [series, status, scope, q, page]);

  useEffect(() => {
    if (loading || !metaLoaded) return;
    const saved = consumeShelfPosition('/books', location.search);
    if (!saved) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (saved.seriesScrollLeft > 0) {
          const bar = document.querySelector('.series-bar');
          if (bar) bar.scrollLeft = saved.seriesScrollLeft;
        }
        if (saved.scrollY > 0) {
          window.scrollTo({ top: saved.scrollY, behavior: 'instant' });
        } else if (saved.bookId) {
          const el = document.querySelector(`[data-book-id="${CSS.escape(saved.bookId)}"]`);
          el?.scrollIntoView({ block: 'center', behavior: 'instant' });
        }
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [loading, metaLoaded, location.search]);

  const handleToggleFavorite = async (book) => {
    const nextFav = !book.isFavorite;
    setBooksData((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === book.id ? { ...it, isFavorite: nextFav } : it)),
    }));
    try {
      await apiFetch(`/api/user/favorites/${book.id}`, { method: nextFav ? 'POST' : 'DELETE' });
    } catch {
      setBooksData((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === book.id ? { ...it, isFavorite: !nextFav } : it)),
      }));
    }
  };

  const totalAll = seriesList.reduce((acc, s) => acc + (s.bookCount || 0), 0);

  return (
    <div className="shelf-page">
      <header className="shelf-header">
        <div>
          <h1>有声绘本馆</h1>
          <p>共 {totalAll || 438} 册分级英语绘本 · 支持双音轨朗读与点词精讲</p>
        </div>
      </header>

      {recentList.length > 0 && (
        <section className="recent-section" aria-label="继续阅读">
          <div className="section-title-row">
            <h2>继续阅读</h2>
          </div>
          <div className="recent-strip">
            {recentList.map((item) => (
              <Link
                key={item.bookId}
                to={`/read/${item.bookId}`}
                state={{ backTo: backToUrl }}
                onClick={() => handleBeforeOpenBook(item.bookId)}
                className="recent-card"
              >
                <img src={mediaUrl(item.coverPath)} alt={item.title} className="recent-cover" />
                <div className="recent-info">
                  <span className="recent-series">{item.seriesTitle}</span>
                  <strong className="recent-title">{item.title}</strong>
                  <span className="recent-page">
                    {item.completed ? '已读完' : `上次读到第 ${item.lastPage || 1} 页`}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="series-bar" aria-label="绘本系列筛选">
        <button
          type="button"
          className={`series-pill ${series === 'all' ? 'active' : ''}`}
          onClick={() => updateQuery({ series: 'all', page: 1 })}
        >
          <span>全部系列</span>
          <em>{totalAll || 438}</em>
        </button>
        {seriesList.map((s) => (
          <button
            key={s.slug}
            type="button"
            className={`series-pill ${series === s.slug ? 'active' : ''}`}
            onClick={() => updateQuery({ series: s.slug, page: 1 })}
          >
            <span>{s.title}</span>
            <em>{s.bookCount}</em>
          </button>
        ))}
      </section>

      <section className="filter-bar">
        <div className="search-box">
          <select
            className="search-scope-select"
            value={scope}
            onChange={(e) => updateQuery({ scope: e.target.value, page: 1 })}
            aria-label="搜索范围"
          >
            {SCOPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="search-sep" aria-hidden="true" />
          <SearchIcon size={17} />
          <input
            type="search"
            placeholder={currentScopeMeta.placeholder}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="搜索绘本"
          />
          {searchInput && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => {
                setSearchInput('');
                updateQuery({ q: '', page: 1 });
              }}
              aria-label="清空搜索"
            >
              <CloseIcon size={15} />
            </button>
          )}
        </div>
        <div className="status-pills" role="group" aria-label="阅读状态筛选">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`status-btn ${status === opt.value ? 'active' : ''}`}
              onClick={() => updateQuery({ status: opt.value, page: 1 })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      <div className="shelf-summary">
        共找到 <strong>{booksData.total}</strong> 册绘本
        {booksData.totalPages > 1 && ` · 第 ${page} / ${booksData.totalPages} 页`}
      </div>

      {error && <div className="shelf-alert">{error}</div>}

      {loading ? (
        <div className="books-grid">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div key={idx} className="book-skeleton" />
          ))}
        </div>
      ) : booksData.items.length === 0 ? (
        <div className="shelf-empty">没有符合当前筛选条件的绘本，试试切换系列或清空搜索词。</div>
      ) : (
        <div className="books-grid">
          {booksData.items.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              searchQuery={q}
              onToggleFavorite={handleToggleFavorite}
              linkState={{ backTo: backToUrl }}
              onBeforeOpen={handleBeforeOpenBook}
            />
          ))}
        </div>
      )}

      {booksData.totalPages > 1 && (
        <nav className="pagination" aria-label="分页导航">
          <button
            type="button"
            className="page-btn"
            disabled={page <= 1}
            onClick={() => {
              updateQuery({ page: page - 1 });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            上一页
          </button>
          <span className="page-info">
            {page} / {booksData.totalPages}
          </span>
          <button
            type="button"
            className="page-btn"
            disabled={page >= booksData.totalPages}
            onClick={() => {
              updateQuery({ page: page + 1 });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            下一页
          </button>
        </nav>
      )}
    </div>
  );
}
