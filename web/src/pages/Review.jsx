import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import { VolumeIcon } from '../components/Icons';
import '../styles/kids/subpages.css';

const RATINGS = [
  { key: 'again', label: '忘记了', sub: '10 分钟后', cls: 'btn-danger' },
  { key: 'hard', label: '有点难', sub: '缩短间隔', cls: 'btn-secondary' },
  { key: 'good', label: '记得', sub: '正常巩固', cls: 'btn-primary' },
  { key: 'easy', label: '太简单', sub: '延长间隔', cls: 'btn-secondary' },
];

export default function Review() {
  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const audioRef = useRef(null);

  useEffect(() => {
    let active = true;
    apiFetch('/api/user/review/due?limit=20')
      .then((res) => { if (active) setQueue(res.due || []); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const current = queue[idx] || null;
  const playWord = (item) => {
    const src = item?.audioPath ? mediaUrl(item.audioPath) : item?.audioUrl;
    if (!src || !audioRef.current) return;
    audioRef.current.src = src;
    audioRef.current.play().catch(() => {});
  };

  const handleRate = async (rating) => {
    if (!current || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch('/api/user/review/submit', { method: 'POST', body: { word: current.word, rating } });
      setDoneCount((c) => c + 1);
      setRevealed(false);
      setIdx((i) => i + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kids-subpage-fit">
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <div className="kids-pane-head" style={{ padding: '0 2px' }}>
        <div className="kids-seg-tabs" role="tablist">
          <Link to="/notebooks" className="kids-seg-tab" style={{ display: 'inline-flex', alignItems: 'center' }}>生词本</Link>
          <Link to="/review" className="kids-seg-tab active" style={{ display: 'inline-flex', alignItems: 'center' }}>每日复习</Link>
        </div>
        <span style={{ fontSize: 12.5, color: 'var(--kids-muted)', fontWeight: 700 }}>
          {current ? `进度 ${idx + 1} / ${queue.length} · 已巩固 ${current.repetitions} 次 · 本次完成 ${doneCount} 词` : `本次已完成 ${doneCount} 词`}
        </span>
      </div>
      {loading ? (
        <div className="kids-pane-card kids-loading-inline" style={{ flex: 1 }} role="status" aria-live="polite">
          <span className="lr-spinner" aria-hidden="true" />
          <span>正在加载今日待复习生词…</span>
        </div>
      ) : !current ? (
        <div className="kids-pane-card" style={{ alignItems: 'center', justifyContent: 'center', flex: 1, textAlign: 'center', gap: 10 }}>
          <strong style={{ fontSize: 18 }}>{doneCount > 0 ? '今日复习已完成！' : '当前暂无到期复习的单词'}</strong>
          <span style={{ fontSize: 13, color: 'var(--kids-muted)' }}>在绘本或课程里点击生词加入生词本即可自动进入复习计划。</span>
          <Link to="/courses" className="btn-primary btn-sm">去首页学习</Link>
        </div>
      ) : (
        <div className="kids-rev-split">
          <div className="kids-pane-card" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 32, fontWeight: 800, fontFamily: 'var(--font-en)' }}>{current.word}</h2>
            {current.ipa?.length > 0 && <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>/{current.ipa.join('/  /')}/</div>}
            {(current.audioPath || current.audioUrl) && (
              <button type="button" className="btn-secondary btn-sm" onClick={() => playWord(current)}>
                <VolumeIcon size={16} /><span>听单词发音</span>
              </button>
            )}
          </div>
          <div className="kids-pane-card" style={{ justifyContent: 'center', gap: 10 }}>
            {!revealed ? (
              <button type="button" className="btn-primary" style={{ alignSelf: 'center', minWidth: 180 }} onClick={() => setRevealed(true)}>
                显示释义与原句
              </button>
            ) : (
              <>
                <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-subtle)', fontSize: 14, lineHeight: 1.5 }}>
                  {(current.zh || []).join('；') || '暂无释义'}
                </div>
                {current.contextSentence && <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontStyle: 'italic' }}>“{current.contextSentence}”</div>}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  {RATINGS.map((r) => (
                    <button key={r.key} type="button" className={r.cls} disabled={submitting} onClick={() => handleRate(r.key)} style={{ flexDirection: 'column', minHeight: 44, gap: 1 }}>
                      <span style={{ fontSize: 13 }}>{r.label}</span><small style={{ opacity: 0.8, fontSize: 10.5 }}>{r.sub}</small>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
