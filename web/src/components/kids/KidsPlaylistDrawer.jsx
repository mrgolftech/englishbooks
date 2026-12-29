import { useEffect, useState } from 'react';
import { apiFetch } from '../../api/client';
import { registerNativeBackHandler } from '../../lib/native';
import { CloseIcon } from '../Icons';

export default function KidsPlaylistDrawer({
  open,
  mediaId,
  activeLessonId,
  customItems,
  customLoading = false,
  customTitle,
  onSelectCustom,
  onClose,
  onSelectLesson,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const usingCustom = Array.isArray(customItems);

  useEffect(() => {
    if (usingCustom || !open || items.length > 0 || !mediaId) return;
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
  }, [usingCustom, open, mediaId, items.length]);

  useEffect(() => {
    setItems([]);
  }, [mediaId]);

  useEffect(() => {
    if (!open) return undefined;
    return registerNativeBackHandler(() => {
      onClose?.();
      return true;
    });
  }, [open, onClose]);

  if (!open) return null;
  const displayItems = usingCustom ? customItems : items;
  const isBusy = usingCustom ? customLoading : loading;
  const titleText = customTitle || '节目列表';

  return (
    <div className="kids-modal-mask" onClick={onClose}>
      <aside
        className="ncm-playlist-drawer"
        onClick={(e) => e.stopPropagation()}
        aria-label="节目播放列表"
      >
        <div className="ncm-playlist-head">
          <strong>{titleText} ({isBusy && !displayItems.length ? '…' : displayItems.length})</strong>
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
          {isBusy && !displayItems.length ? (
            <div className="kids-loading-inline" style={{ minHeight: 120 }}>
              <span className="lr-spinner" aria-hidden="true" />
              <span>加载节目单…</span>
            </div>
          ) : displayItems.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--kids-muted)', fontSize: 13 }}>
              暂无更多节目
            </div>
          ) : (
            displayItems.map((it, idx) => {
              const id = usingCustom ? it.id : it.lessonId;
              const isCur = String(id) === String(activeLessonId);
              const seqLabel = usingCustom
                ? String(it.number || idx + 1).padStart(2, '0')
                : String(it.seq || idx + 1).padStart(2, '0');
              return (
                <button
                  key={id}
                  type="button"
                  className={`ncm-playlist-item ${isCur ? 'active' : ''}`}
                  onClick={() => {
                    onClose?.();
                    if (!isCur) {
                      if (usingCustom) onSelectCustom?.(id);
                      else onSelectLesson?.(id);
                    }
                  }}
                >
                  <span className="ncm-playlist-seq">{seqLabel}</span>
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
