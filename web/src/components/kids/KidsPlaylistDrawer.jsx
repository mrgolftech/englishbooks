import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client';
import { CloseIcon } from '../Icons';

export default function KidsPlaylistDrawer({
  open,
  mediaId,
  activeLessonId,
  onClose,
  onSelectLesson,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || items.length > 0 || !mediaId) return;
    let active = true;
    setLoading(true);
    apiFetch(`/api/courses/books/${encodeURIComponent(mediaId)}`)
      .then((res) => {
        if (!active) return;
        const list = [];
        (res.chapters || []).forEach((ch) => (ch.lessons || []).forEach((l) => list.push(l)));
        if (!list.length && Array.isArray(res.lessons)) list.push(...res.lessons);
        setItems(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, mediaId, items.length]);

  useEffect(() => {
    setItems([]);
  }, [mediaId]);

  if (!open) return null;

  return (
    <div className="kids-modal-mask" onClick={onClose}>
      <aside
        className="ncm-playlist-drawer"
        onClick={(e) => e.stopPropagation()}
        aria-label="节目播放列表"
      >
        <div className="ncm-playlist-head">
          <strong>节目列表 ({items.length || '…'})</strong>
          <button
            type="button"
            className="kids-modal-close"
            style={{ position: 'static' }}
            onClick={onClose}
            aria-label="关闭列表"
          >
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="ncm-playlist-list">
          {loading ? (
            <div className="kids-loading-inline" style={{ minHeight: 120 }}>
              <span className="lr-spinner" aria-hidden="true" />
              <span>加载节目单…</span>
            </div>
          ) : items.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--kids-muted)', fontSize: 13 }}>
              暂无更多节目
            </div>
          ) : (
            items.map((it) => {
              const isCur = String(it.lessonId) === String(activeLessonId);
              return (
                <button
                  key={it.lessonId}
                  type="button"
                  className={`ncm-playlist-item ${isCur ? 'active' : ''}`}
                  onClick={() => {
                    onClose?.();
                    if (!isCur) onSelectLesson?.(it.lessonId);
                  }}
                >
                  <span className="ncm-playlist-seq">{String(it.seq || 0).padStart(2, '0')}</span>
                  <span className="ncm-playlist-title">{it.title}</span>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
