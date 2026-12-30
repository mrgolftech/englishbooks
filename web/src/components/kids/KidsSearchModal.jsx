import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../../api/client';
import { registerNativeBackHandler } from '../../lib/native';
import CourseImg from '../CourseImg';
import { ArrowLeftIcon, CloseIcon, SearchIcon } from '../Icons';
import '../../styles/kids/shelf.css';
import './KidsSearchModal.css';

const HOT_TERMS = ['Peppa', 'RAZ', '海尼曼', '牛津树', 'Bluey', 'Super Simple', 'Phonics', 'Big Green Forest'];

export default function KidsSearchModal({ open, onClose, initialScope = 'all', onBookFilter }) {
  const [scope, setScope] = useState(initialScope === 'lesson' ? 'all' : initialScope);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    return registerNativeBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  useEffect(() => {
    if (open) setScope(onBookFilter && initialScope === 'current' ? 'current' : initialScope === 'book' ? 'book' : 'all');
  }, [open, initialScope, onBookFilter]);

  const executeSearch = useCallback(
    async (rawQ, activeScope) => {
      const q = String(rawQ || '').trim();
      if (!q) {
        setHits([]);
        setSearched(false);
        if (onBookFilter) onBookFilter('');
        return;
      }
      if (activeScope === 'current' && onBookFilter) {
        onBookFilter(q);
        onClose();
        return;
      }
      setSearching(true);
      setSearched(true);
      try {
        const wantCourses = activeScope === 'all' || activeScope === 'lesson';
        const wantBooks = activeScope === 'all' || activeScope === 'book';
        const [courseRes, bookRes] = await Promise.all([
          wantCourses ? apiFetch(`/api/courses/search?q=${encodeURIComponent(q)}&limit=18`).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
          wantBooks ? apiFetch(`/api/books?q=${encodeURIComponent(q)}&limit=12`).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
        ]);
        const courseHits = (courseRes.items || []).map((h) => ({
          key: `l-${h.lessonId}`,
          to: `/courses/${h.mediaId}/lessons/${h.lessonId}`,
          img: h.snapshotUrl,
          fallback: h.snapshotFallbackUrl,
          badge: '课程',
          title: `${h.bookTitle} · ${h.lessonTitle}`,
          sub: h.snippet || '启蒙课程课时',
        }));
        const bookHits = (bookRes.items || []).map((b) => ({
          key: `b-${b.id}`,
          to: `/read/${b.id}`,
          img: mediaUrl(b.coverPath),
          fallback: '',
          badge: '动画精讲',
          title: `${b.seriesTitle} · #${b.number} ${b.title}`,
          sub: b.matchedLine?.text || `${b.pageCount} 页 · 双音轨精讲`,
        }));
        setHits([...courseHits, ...bookHits]);
      } finally {
        setSearching(false);
      }
    },
    [onBookFilter, onClose]
  );

  useEffect(() => {
    if (!open || scope === 'current') return undefined;
    const t = setTimeout(() => {
      if (query.trim()) executeSearch(query, scope);
      else {
        setHits([]);
        setSearched(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [open, query, scope, executeSearch]);

  if (!open) return null;

  const scopes = [
    ...(onBookFilter ? [['current', '本册']] : []),
    ['all', '全部'],
    ['lesson', '启蒙课程'],
    ['book', '动画精讲'],
  ];

  return (
    <div className="kids-root kids-fs-search" role="dialog" aria-modal="true" aria-label="全屏搜索">
      <form
        className="kids-fs-search-top"
        onSubmit={(e) => {
          e.preventDefault();
          executeSearch(query, scope);
        }}
      >
        <button type="button" className="kids-back-btn" onClick={onClose}>
          <ArrowLeftIcon size={18} />
          <span>返回</span>
        </button>
        <div className="kids-fs-search-box">
          <SearchIcon size={16} style={{ color: 'var(--kids-muted)', flexShrink: 0 }} />
          <input
            type="text"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索课程名、绘本名或英文台词…"
            autoFocus
          />
          {query && (
            <button type="button" className="kids-fs-clear" onClick={() => { setQuery(''); setHits([]); setSearched(false); }} aria-label="清空">
              <CloseIcon size={15} />
            </button>
          )}
        </div>
        <button type="submit" className="kids-pill-btn active" style={{ padding: '0 16px' }}>
          搜索
        </button>
      </form>

      <div className="kids-fs-scope-bar">
        <div className="kids-seg-tabs" role="tablist" aria-label="搜索范围">
          {scopes.map(([k, label]) => (
            <button key={k} type="button" className={`kids-seg-tab ${scope === k ? 'active' : ''}`} onClick={() => setScope(k)}>
              {label}
            </button>
          ))}
        </div>
        {searched && !searching && (
          <span style={{ fontSize: 12, color: 'var(--kids-muted)', fontWeight: 700 }}>找到 {hits.length} 条结果</span>
        )}
      </div>

      <main className="kids-fs-search-body">
        {searching ? (
          <div className="kids-loading-inline" role="status" aria-live="polite">
            <span className="lr-spinner" aria-hidden="true" />
            <span>正在全库搜索…</span>
          </div>
        ) : !searched ? (
          <div className="kids-fs-hot">
            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--kids-muted)' }}>热门搜索</div>
            <div className="kids-fs-hot-chips">
              {HOT_TERMS.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="kids-pill-btn"
                  onClick={() => {
                    setQuery(term);
                    executeSearch(term, scope === 'current' ? 'all' : scope);
                  }}
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        ) : hits.length === 0 ? (
          <div className="kids-loading-inline">未找到与「{query.trim()}」相关的课程或绘本</div>
        ) : (
          <div className="kids-fs-search-grid">
            {hits.map((h) => (
              <Link key={h.key} to={h.to} className="kids-fs-hit-card" onClick={onClose}>
                <CourseImg src={h.img} fallbackSrc={h.fallback} alt={h.title} className="kids-fs-hit-thumb" />
                <div className="kids-fs-hit-info">
                  <div className="kids-fs-hit-head">
                    <span className="kids-fs-hit-badge">{h.badge}</span>
                    <strong className="kids-fs-hit-title">{h.title}</strong>
                  </div>
                  <div className="kids-fs-hit-sub">{h.sub}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
