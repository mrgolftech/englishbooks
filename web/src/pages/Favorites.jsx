import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import BookCard from '../components/BookCard';
import { consumeShelfPosition, saveShelfPosition } from '../utils/shelfPosition';

export default function Favorites() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const handleBeforeOpenBook = useCallback((book) => {
    saveShelfPosition({
      pathname: '/favorites',
      search: '',
      scrollY: window.scrollY,
      bookId: book?.id || '',
    });
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch('/api/user/favorites')
      .then((res) => {
        if (!active) return;
        setItems(
          (res.items || []).map((r) => ({
            ...r,
            isFavorite: true,
            progress: r.lastPage || r.completed ? { lastPage: r.lastPage, completed: r.completed } : null,
          }))
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    const saved = consumeShelfPosition('/favorites', '');
    if (!saved) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (saved.scrollY > 0) window.scrollTo({ top: saved.scrollY, behavior: 'instant' });
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [loading]);

  const handleToggle = async (book) => {
    setItems((prev) => prev.filter((x) => x.id !== book.id));
    try {
      await apiFetch(`/api/user/favorites/${book.id}`, { method: 'DELETE' });
    } catch {
      setItems((prev) => [book, ...prev]);
    }
  };

  return (
    <div className="page-wrap">
      <header className="page-head">
        <div>
          <h1>我的收藏</h1>
          <p>共收藏 {items.length} 册绘本，点击封面即可继续阅读</p>
        </div>
        <Link to="/" className="btn-secondary">去书架逛逛</Link>
      </header>

      {loading ? (
        <div className="panel-card">正在加载收藏列表...</div>
      ) : items.length === 0 ? (
        <div className="shelf-empty">还没有收藏任何绘本，点击书架卡片右上角心形图标即可收藏。</div>
      ) : (
        <div className="books-grid">
          {items.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              onToggleFavorite={handleToggle}
              linkState={{ backTo: '/favorites' }}
              onBeforeOpen={handleBeforeOpenBook}
            />
          ))}
        </div>
      )}
    </div>
  );
}
