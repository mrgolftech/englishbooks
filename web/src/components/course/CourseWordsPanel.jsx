import { useRef, useState } from 'react';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import CourseImg from '../CourseImg';
import { BookmarkIcon, CheckCircleIcon, VolumeIcon } from '../Icons';

export default function CourseWordsPanel({ words = [], mediaId, lessonId }) {
  const { defaultNotebookId } = useAuth();
  const [savedSet, setSavedSet] = useState(() => new Set());
  const [savingAll, setSavingAll] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const audioRef = useRef(null);

  const playSound = (media) => {
    const src = media?.url || media?.fallbackUrl;
    if (!src || !audioRef.current) return;
    audioRef.current.src = src;
    audioRef.current.onerror = () => {
      if (media?.fallbackUrl && audioRef.current && audioRef.current.src !== media.fallbackUrl) {
        audioRef.current.src = media.fallbackUrl;
        audioRef.current.play().catch(() => {});
      }
    };
    audioRef.current.play().catch(() => {});
  };

  const saveWord = async (w) => {
    if (!defaultNotebookId || !w?.word) return;
    const key = w.word.toLowerCase();
    try {
      await apiFetch(`/api/user/notebooks/${defaultNotebookId}/items`, {
        method: 'POST',
        body: {
          word: key,
          ipa: (w.phonetic || '').replace(/^\[|\]$/g, ''),
          zh: (w.chinese || '').replace(/\n+/g, '；'),
          courseMediaId: mediaId,
          courseLessonId: lessonId,
          contextSentence: w.sample || '',
        },
      });
      setSavedSet((prev) => new Set(prev).add(key));
    } catch {
      setStatusMsg('加入生词本失败，请稍后重试');
    }
  };

  const saveAll = async () => {
    if (!defaultNotebookId || savingAll || !words.length) return;
    setSavingAll(true);
    setStatusMsg('');
    try {
      for (const w of words) {
        const key = String(w.word || '').toLowerCase();
        if (!key || savedSet.has(key)) continue;
        await saveWord(w);
      }
      setStatusMsg(`已将本课 ${words.length} 个词汇加入生词本并同步到间隔复习队列`);
    } finally {
      setSavingAll(false);
    }
  };

  if (!words.length) {
    return <div className="cl-stage-card">本课暂无配套词卡</div>;
  }

  return (
    <div className="cl-stage-card">
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <div className="cl-controls">
        <div>
          <strong style={{ fontSize: 16 }}>本课词卡（{words.length} 词）</strong>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>点击听单词与例句发音，支持一键收入生词本</div>
        </div>
        <button type="button" className="btn-primary btn-sm" disabled={savingAll} onClick={saveAll}>
          <BookmarkIcon size={15} />
          <span>{savingAll ? '正在加入...' : '全部加入生词本'}</span>
        </button>
      </div>
      {statusMsg && <div className="course-tip-box" style={{ color: 'var(--success)' }}>{statusMsg}</div>}

      <div className="cl-word-grid">
        {words.map((w, idx) => {
          const key = String(w.word || '').toLowerCase();
          const isSaved = savedSet.has(key);
          return (
            <article key={`${key}-${idx}`} className="cl-word-card">
              {(w.picture?.url || w.picture?.fallbackUrl) && (
                <CourseImg src={w.picture.url} fallbackSrc={w.picture.fallbackUrl} alt={w.word} className="cl-word-pic" />
              )}
              <div className="cl-word-head">
                <div>
                  <strong style={{ fontSize: 17, fontFamily: 'var(--font-en)' }}>{w.word}</strong>
                  {w.phonetic && <span style={{ marginLeft: 8, fontSize: 12, color: 'var(--text-muted)' }}>{w.phonetic}</span>}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(w.audio?.url || w.audio?.fallbackUrl) && (
                    <button type="button" className="btn-secondary btn-sm" onClick={() => playSound(w.audio)} title="单词发音">
                      <VolumeIcon size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className={isSaved ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                    onClick={() => saveWord(w)}
                    disabled={isSaved}
                  >
                    {isSaved ? <CheckCircleIcon size={15} /> : <BookmarkIcon size={15} />}
                    <span>{isSaved ? '已收' : '生词'}</span>
                  </button>
                </div>
              </div>
              {w.chinese && <div style={{ fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'pre-line' }}>{w.chinese}</div>}
              {w.sample && (
                <div className="cl-word-sample">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <span style={{ fontFamily: 'var(--font-en)', fontSize: 13 }}>{w.sample}</span>
                    {(w.sampleAudio?.url || w.sampleAudio?.fallbackUrl) && (
                      <button type="button" className="btn-secondary btn-sm" onClick={() => playSound(w.sampleAudio)} title="例句发音">
                        <VolumeIcon size={14} />
                      </button>
                    )}
                  </div>
                  {w.sampleCn && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{w.sampleCn}</div>}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
