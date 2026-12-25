import { useEffect, useRef, useState } from 'react';
import { apiFetch, mediaUrl } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { BookmarkIcon, CloseIcon, VolumeIcon } from '../Icons';
import './WordLookupModal.css';

export default function WordLookupModal({ query, bookId, courseMediaId, courseLessonId, onClose }) {
  const { defaultNotebookId } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedItem, setSavedItem] = useState(null);
  const [playErr, setPlayErr] = useState('');
  const audioRef = useRef(null);
  const stopTimerRef = useRef(null);

  useEffect(() => {
    if (!query?.word) return;
    let active = true;
    setLoading(true);
    setPlayErr('');
    const qs = new URLSearchParams();
    if (bookId) qs.set('bookId', bookId);
    if (query.pageNo) qs.set('pageNo', String(query.pageNo));
    apiFetch(`/api/dict/${encodeURIComponent(query.word)}?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        setSavedItem(res.savedItem || null);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (stopTimerRef.current) clearTimeout(stopTimerRef.current);
      if (audioRef.current) audioRef.current.pause();
    };
  }, [query, bookId]);

  if (!query) return null;

  const playAudio = async () => {
    const el = audioRef.current;
    if (!el || !data) return;
    setPlayErr('');
    if (stopTimerRef.current) clearTimeout(stopTimerRef.current);

    const directPath = data.entry?.audioPath;
    const directUrl = data.entry?.audioUrl;
    const clip = data.pageClip || data.entry?.clip;

    try {
      if (directPath || directUrl) {
        el.src = directPath ? mediaUrl(directPath) : directUrl;
        el.currentTime = 0;
        await el.play();
      } else if (clip?.audioPath) {
        el.src = mediaUrl(clip.audioPath);
        await new Promise((resolve) => {
          const onMeta = () => {
            el.removeEventListener('loadedmetadata', onMeta);
            resolve();
          };
          if (el.readyState >= 1) resolve();
          else el.addEventListener('loadedmetadata', onMeta);
        });
        el.currentTime = Math.max(0, clip.startSec || 0);
        await el.play();
        const durMs = Math.max(250, ((clip.endSec || 0) - (clip.startSec || 0)) * 1000 + 80);
        stopTimerRef.current = setTimeout(() => el.pause(), durMs);
      } else {
        setPlayErr('暂无该词离线发音');
      }
    } catch {
      setPlayErr('音频播放失败，请重试');
    }
  };

  const handleSave = async () => {
    if (!defaultNotebookId || saving) return;
    setSaving(true);
    try {
      if (savedItem) {
        await apiFetch(`/api/user/notebooks/${savedItem.notebookId}/items/${savedItem.id}`, {
          method: 'DELETE',
        });
        setSavedItem(null);
      } else {
        const wordToSave = data?.matchedWord || query.word.toLowerCase();
        const ipa = (data?.entry?.ipa || []).slice(0, 2).join(', ');
        const zh = data?.contextPatch
          ? `${data.contextPatch.phrase}：${data.contextPatch.zh}`
          : (data?.entry?.zh || []).slice(0, 3).join('；');
        const res = await apiFetch(`/api/user/notebooks/${defaultNotebookId}/items`, {
          method: 'POST',
          body: {
            word: wordToSave,
            ipa,
            zh,
            bookId,
            pageNo: query.pageNo,
            courseMediaId: courseMediaId || undefined,
            courseLessonId: courseLessonId || undefined,
            contextSentence: query.contextSentence || '',
          },
        });
        setSavedItem({ id: res.id, notebookId: defaultNotebookId });
      }
    } finally {
      setSaving(false);
    }
  };

  const hasAudio = Boolean(
    data?.entry?.audioPath || data?.entry?.audioUrl || data?.pageClip?.audioPath || data?.entry?.clip?.audioPath
  );

  return (
    <div className="lookup-backdrop" onClick={onClose} role="presentation">
      <div
        className="lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-label="点词查词"
        onClick={(e) => e.stopPropagation()}
      >
        <audio ref={audioRef} preload="none" />
        <div className="lookup-head">
          <div>
            <h3>{data?.entry?.head || query.word}</h3>
            {data?.entry?.ipa?.length > 0 && (
              <div className="lookup-ipa">/{data.entry.ipa.join('/  /')}/</div>
            )}
          </div>
          <div className="lookup-head-actions">
            {hasAudio && (
              <button type="button" className="lookup-play-btn" onClick={playAudio} aria-label="播放发音">
                <VolumeIcon size={18} />
                <span>发音</span>
              </button>
            )}
            <button type="button" className="lookup-close-btn" onClick={onClose} aria-label="关闭">
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        {loading ? (
          <p className="lookup-status">正在查询词典...</p>
        ) : !data?.found ? (
          <p className="lookup-status">词典暂未收录 “{query.word}”，可尝试查询原形。</p>
        ) : (
          <div className="lookup-body">
            {data.contextPatch && (
              <div className="lookup-patch">
                <span className="patch-tag">本页语境释义</span>
                <strong>{data.contextPatch.phrase}</strong>
                <span>{data.contextPatch.zh}</span>
              </div>
            )}

            {data.entry?.zh?.length > 0 && (
              <ul className="lookup-zh-list">
                {data.entry.zh.map((m, idx) => (
                  <li key={idx}>{m}</li>
                ))}
              </ul>
            )}

            {query.contextSentence && (
              <div className="lookup-context">
                <span>原句：</span>
                {query.contextSentence}
              </div>
            )}
            {playErr && <p className="lookup-err">{playErr}</p>}
          </div>
        )}

        <div className="lookup-foot">
          <button
            type="button"
            className={`lookup-save-btn ${savedItem ? 'is-saved' : ''}`}
            onClick={handleSave}
            disabled={loading || saving || !defaultNotebookId}
          >
            <BookmarkIcon size={17} />
            <span>{savedItem ? '已在生词本（点击移除）' : '加入生词本'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
