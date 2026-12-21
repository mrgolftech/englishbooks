import { Link } from 'react-router-dom';
import { mediaUrl } from '../api/client';
import { HeartIcon } from './Icons';
import './BookCard.css';

export default function BookCard({ book, onToggleFavorite }) {
  const totalPages = Math.max(1, book.pageCount || 1);
  const lastPage = book.progress?.lastPage || 0;
  const pct = book.progress?.completed
    ? 100
    : lastPage > 0
      ? Math.min(99, Math.round((lastPage / totalPages) * 100))
      : 0;

  return (
    <article className="book-card">
      <Link to={`/read/${book.id}`} className="book-cover-link">
        <div className="book-cover-box">
          <img
            src={mediaUrl(book.coverPath)}
            alt={book.title}
            loading="lazy"
            className="book-cover-img"
          />
          <span className="book-badge-num">#{book.number}</span>
          {book.progress?.completed && <span className="book-badge-done">已读完</span>}
        </div>
      </Link>

      <button
        type="button"
        className={`book-fav-btn ${book.isFavorite ? 'is-fav' : ''}`}
        aria-label={book.isFavorite ? '取消收藏' : '收藏绘本'}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleFavorite?.(book);
        }}
      >
        <HeartIcon size={17} filled={book.isFavorite} />
      </button>

      <Link to={`/read/${book.id}`} className="book-body">
        <div className="book-series-tag">{book.seriesTitle}</div>
        <h3 className="book-title" title={book.title}>
          {book.title}
        </h3>
        {book.mission && book.mission !== book.seriesTitle && (
          <p className="book-mission" title={book.mission}>
            {book.mission}
          </p>
        )}
        <div className="book-meta">
          <span>{book.pageCount} 页</span>
          {book.hasLearning && <span className="meta-pill">精讲</span>}
          {book.hasAnimTiming && <span className="meta-pill">双音轨</span>}
        </div>
        {pct > 0 && (
          <div className="book-progress" aria-label={`阅读进度 ${pct}%`}>
            <div className="book-progress-bar" style={{ width: `${pct}%` }} />
          </div>
        )}
      </Link>
    </article>
  );
}
