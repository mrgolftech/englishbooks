import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import CourseImg from '../CourseImg';
import { ArrowLeftIcon, HeartIcon, VolumeIcon } from '../Icons';

function pickChoices(target, pool) {
  const correctZh = target.chinese;
  const others = [];
  const seen = new Set([correctZh]);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  for (const item of shuffled) {
    if (!item?.chinese || seen.has(item.chinese)) continue;
    if (String(item.word || '').toLowerCase() === target.word.toLowerCase()) continue;
    seen.add(item.chinese);
    others.push(item.chinese);
    if (others.length >= 3) break;
  }
  while (others.length < 3) others.push(`其他词义 ${others.length + 1}`);
  return [correctZh, ...others].sort(() => Math.random() - 0.5);
}

export default function KidsVocabQuiz({ words = [], distractorPool = [], mediaId, onExit }) {
  const { defaultNotebookId } = useAuth();
  const [queue, setQueue] = useState(() => [...words]);
  const [missed, setMissed] = useState([]);
  const [picked, setPicked] = useState('');
  const [savedSet, setSavedSet] = useState(() => new Set());
  const audioRef = useRef(null);
  const timerRef = useRef(null);

  const current = queue[0] || null;
  const choices = useMemo(
    () => (current ? pickChoices(current, distractorPool) : []),
    [current, distractorPool]
  );

  const playAudio = useCallback((media) => {
    const src = media?.url || media?.fallbackUrl;
    const el = audioRef.current;
    if (!src || !el) return;
    el.src = src;
    el.onerror = () => {
      if (media?.fallbackUrl && el.src !== media.fallbackUrl) {
        el.src = media.fallbackUrl;
        el.play().catch(() => {});
      }
    };
    el.play().catch(() => {});
  }, []);

  useEffect(() => {
    if (current?.audio) playAudio(current.audio);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [current, playAudio]);

  const handleSaveWord = async (w) => {
    if (!defaultNotebookId || !w?.word) return;
    const key = w.word.toLowerCase();
    try {
      await apiFetch(`/api/user/notebooks/${defaultNotebookId}/items`, {
        method: 'POST',
        body: {
          word: key,
          ipa: (w.phonetic || '').replace(/^\[|\]$/g, ''),
          zh: w.chinese,
          courseMediaId: mediaId,
          courseLessonId: w.lessonId || '',
          contextSentence: w.sample || '',
        },
      });
      setSavedSet((prev) => new Set(prev).add(key));
    } catch {
      // ignore error
    }
  };

  const handleChoose = (opt) => {
    if (!current || picked) return;
    setPicked(opt);
    const isCorrect = opt === current.chinese;
    if (!isCorrect) {
      playAudio(current.audio);
      setMissed((prev) => (prev.some((m) => m.word === current.word) ? prev : [...prev, current]));
    }
    timerRef.current = setTimeout(() => {
      setPicked('');
      setQueue((prev) => {
        const [head, ...rest] = prev;
        if (!head) return [];
        return isCorrect ? rest : [...rest, head];
      });
    }, isCorrect ? 550 : 1200);
  };

  if (!current) {
    return (
      <div className="kids-root kids-vocab-page">
        <header className="kids-book-top">
          <button type="button" className="kids-back-btn" onClick={onExit}>
            <ArrowLeftIcon size={18} />
            <span>返回选词</span>
          </button>
          <strong style={{ fontSize: 17 }}>练习完成</strong>
          <span />
        </header>
        <div className="kids-quiz-stage" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: 38 }}>🎉</div>
          <h2 style={{ margin: 0 }}>太棒了！全部 {words.length} 个单词已掌握</h2>
          <p style={{ margin: 0, color: 'var(--kids-muted)', fontSize: 14 }}>
            {missed.length > 0 ? `本轮共攻克 ${missed.length} 个易错词，可一键加入生词本进入 SM-2 复习` : '全部一次答对，继续保持！'}
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            {missed.length > 0 && (
              <button
                type="button"
                className="kids-btn-confirm"
                style={{ padding: '0 22px' }}
                onClick={async () => {
                  for (const m of missed) await handleSaveWord(m);
                }}
              >
                错词一键入生词本 ({missed.length})
              </button>
            )}
            <button type="button" className="kids-btn-cancel" style={{ padding: '0 22px' }} onClick={() => { setQueue([...words]); setMissed([]); }}>
              再练一遍
            </button>
            <button type="button" className="kids-btn-confirm" style={{ padding: '0 22px' }} onClick={onExit}>
              返回选词
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isSaved = savedSet.has(current.word.toLowerCase());
  const hasPic = Boolean(current.picture?.url || current.picture?.fallbackUrl);

  return (
    <div className="kids-root kids-vocab-page">
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <header className="kids-book-top">
        <button type="button" className="kids-back-btn" onClick={onExit}>
          <ArrowLeftIcon size={18} />
          <span>需学习 {queue.length}</span>
        </button>
        <button
          type="button"
          className={`kids-pill-btn ${isSaved ? 'active' : ''}`}
          onClick={() => handleSaveWord(current)}
          aria-label="加入生词本"
        >
          <HeartIcon size={17} filled={isSaved} />
          <span>{isSaved ? '已入生词本' : '生词本'}</span>
        </button>
      </header>

      <main className="kids-quiz-stage">
        <div className="kids-quiz-prompt">
          {hasPic && (
            <CourseImg src={current.picture.url} fallbackSrc={current.picture.fallbackUrl} alt={current.word} className="kids-quiz-pic" />
          )}
          <div style={{ minWidth: 0 }}>
            <div className="kids-quiz-word-row">
              <h1 className="kids-quiz-word">{current.word}</h1>
              <button
                type="button"
                className="kids-pill-btn icon-only"
                onClick={() => playAudio(current.audio)}
                aria-label="朗读单词"
              >
                <VolumeIcon size={18} style={{ color: 'var(--kids-blue)' }} />
              </button>
            </div>
            {current.phonetic && (
              <div style={{ fontSize: 13, color: 'var(--kids-muted)', marginTop: 2 }}>{current.phonetic}</div>
            )}
            {current.sample && (
              <div className="kids-quiz-sample">
                <span>{current.sample}</span>
                {(current.sampleAudio?.url || current.sampleAudio?.fallbackUrl) && (
                  <button
                    type="button"
                    className="kids-pill-btn icon-only"
                    style={{ width: 32, minHeight: 32 }}
                    onClick={() => playAudio(current.sampleAudio)}
                    aria-label="朗读例句"
                  >
                    <VolumeIcon size={14} style={{ color: 'var(--kids-blue)' }} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="kids-quiz-choices" role="group" aria-label="四选一释义">
          {choices.map((opt) => {
            const isPicked = picked === opt;
            const isCorrect = opt === current.chinese;
            const cls = picked
              ? isCorrect
                ? 'correct'
                : isPicked
                  ? 'wrong'
                  : ''
              : '';
            return (
              <button key={opt} type="button" className={`kids-choice-btn ${cls}`} onClick={() => handleChoose(opt)}>
                {opt}
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
