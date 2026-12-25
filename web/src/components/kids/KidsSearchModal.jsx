import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../../api/client';
import { registerNativeBackHandler } from '../../lib/native';
import CourseImg from '../CourseImg';
import { CloseIcon } from '../Icons';

export default function KidsSearchModal({ open, onClose, initialScope = 'lesson', onBookFilter }) {
  const [scope, setScope] = useState(initialScope);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    return registerNativeBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  useEffect(() => {
    if (open) setScope(initialScope);
  }, [open, initialScope]);

  if (!open) return null;

  const runSearch = async (e) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) {
      setHits([]);
      if (onBookFilter) onBookFilter('');
      return;
    }
    if (scope === 'current' && onBookFilter) {
      onBookFilter(q);
      onClose();
      return;
    }
    setSearching(true);
    try {
      if (scope === 'book') {
        const res = await apiFetch(`/api/books?q=${encodeURIComponent(q)}&limit=12`);
        setHits(
          (res.items || []).map((b) => ({
            key: `b-${b.id}`,
            to: `/read/${b.id}`,
            img: mediaUrl(b.coverPath),
            title: `${b.seriesTitle} · #${b.number} ${b.title}`,
            sub: b.matchedLine?.text || `${b.pageCount} 页 · 精讲绘本`,
          }))
        );
      } else {
        const res = await apiFetch(`/api/courses/search?q=${encodeURIComponent(q)}&limit=14`);
        setHits(
          (res.items || []).map((h) => ({
            key: `l-${h.lessonId}`,
            to: `/courses/${h.mediaId}/lessons/${h.lessonId}`,
            img: h.snapshotUrl,
            fallback: h.snapshotFallbackUrl,
            title: `${h.bookTitle} · ${h.lessonTitle}`,
            sub: h.snippet || '课程课时',
          }))
        );
      }
    } catch {
      setHits([]);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="kids-modal-mask" role="dialog" aria-modal="true" aria-label="搜索课程与绘本" onClick={onClose}>
      <form className="kids-search-modal" onSubmit={runSearch} onClick={(e) => e.stopPropagation()}>
        <div className="kids-modal-head">
          <span>搜索</span>
          <button type="button" className="kids-modal-close" onClick={onClose} aria-label="关闭搜索">
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="kids-search-bar">
          <select className="kids-search-scope" value={scope} onChange={(e) => setScope(e.target.value)} aria-label="搜索范围">
            {onBookFilter && <option value="current">本册</option>}
            <option value="lesson">课本</option>
            <option value="book">绘本</option>
          </select>
          <input
            type="search"
            className="kids-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="请输入内容名称或英文台词..."
            autoFocus
          />
        </div>
        {searching && <div style={{ fontSize: 13, color: 'var(--kids-muted)', textAlign: 'center' }}>正在搜索...</div>}
        {!searching && hits.length > 0 && (
          <div className="kids-search-results">
            {hits.map((h) => (
              <Link key={h.key} to={h.to} className="kids-search-hit" onClick={onClose}>
                <CourseImg src={h.img} fallbackSrc={h.fallback} alt={h.title} style={{ width: 46, height: 34, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--kids-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.sub}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
        <div className="kids-modal-btns">
          <button type="button" className="kids-btn-cancel" onClick={onClose}>取消</button>
          <button type="submit" className="kids-btn-confirm">确定</button>
        </div>
      </form>
    </div>
  );
}
