import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import CourseImg from '../components/CourseImg';
import { HeartIcon } from '../components/Icons';
import '../styles/kids/shelf.css';
import '../styles/kids/subpages.css';

export default function Favorites() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch('/api/user/favorites')
      .then((res) => {
        if (active) setItems(res.items || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const handleRemove = async (e, book) => {
    e.preventDefault();
    e.stopPropagation();
    setItems((prev) => prev.filter((x) => x.id !== book.id));
    try {
      await apiFetch(`/api/user/favorites/${book.id}`, { method: 'DELETE' });
    } catch {
      setItems((prev) => [book, ...prev]);
    }
  };

  return (
    <div className="kids-subpage-fit">
      <div className="kids-pane-head" style={{ padding: '0 2px' }}>
        <span style={{ fontSize: 13, color: 'var(--kids-muted)', fontWeight: 700 }}>
          共收藏 {items.length} 册绘本，点击封面继续阅读
        </span>
        <Link to="/courses?section=intensive-books" className="btn-secondary btn-sm">去动画精讲</Link>
      </div>
      <div className="kids-pane-scroll">
        {loading ? (
          <div className="kids-loading-inline" role="status" aria-live="polite">
            <span className="lr-spinner" aria-hidden="true" />
            <span>正在加载收藏列表…</span>
          </div>
        ) : items.length === 0 ? (
          <div className="shelf-empty">还没有收藏任何绘本，在阅读器点击右上角心形按钮即可收藏。</div>
        ) : (
          <div className="kids-shelf-grid">
            {items.map((book) => (
              <Link
                key={book.id}
                to={`/read/${book.id}`}
                state={{ backTo: '/favorites' }}
                className="kids-book-tile"
              >
                <div className="kids-book-cover-box">
                  <CourseImg src={mediaUrl(book.coverPath)} alt={book.title} />
                  <button
                    type="button"
                    className="kids-corner-tag"
                    style={{ top: 6, right: 6, bottom: 'auto', border: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 28, minHeight: 28, padding: 0 }}
                    onClick={(e) => handleRemove(e, book)}
                    aria-label="取消收藏"
                    title="取消收藏"
                  >
                    <HeartIcon size={13} filled />
                  </button>
                  <span className="kids-corner-tag">
                    {book.completed ? '已读完' : book.lastPage ? `第 ${book.lastPage} 页` : '精讲'}
                  </span>
                </div>
                <div className="kids-book-tile-meta">
                  <h3 className="kids-book-tile-title">#{book.number} {book.title}</h3>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
