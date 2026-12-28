import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import CourseImg from '../CourseImg';
import { ArrowLeftIcon, ArrowRightIcon, BookmarkIcon, HeartIcon, SparklesIcon, VolumeIcon } from '../Icons';
import { KidsStageIcon } from './KidsStageIcons';
import KidsVocabQuiz from './KidsVocabQuiz';

export default function KidsLessonWordsStage({
  book,
  lesson,
  availableModes = [],
  onSelectMode,
}) {
  const { defaultNotebookId } = useAuth();
  const words = useMemo(() => lesson.words || [], [lesson.words]);
  const [idx, setIdx] = useState(0);
  const [quizOpen, setQuizOpen] = useState(false);
  const [savedSet, setSavedSet] = useState(() => new Set());
  const [controlsVisible, setControlsVisible] = useState(true);
  const audioRef = useRef(null);
  const hideTimerRef = useRef(null);

  const scheduleHide = useCallback(() => {
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3800);
  }, []);

  const pokeControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    if (controlsVisible) scheduleHide();
    return () => clearTimeout(hideTimerRef.current);
  }, [controlsVisible, scheduleHide]);

  const playSound = (media) => {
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
          courseMediaId: book.mediaId,
          courseLessonId: lesson.lessonId,
          contextSentence: w.sample || '',
        },
      });
      setSavedSet((prev) => new Set(prev).add(key));
    } catch {
      // ignore error
    }
  };

  const quizList = useMemo(
    () =>
      words
        .filter((w) => w.word && w.chinese)
        .map((w) => ({
          ...w,
          chinese: String(w.chinese || '').replace(/\r?\n+/g, '；').trim(),
          lessonId: lesson.lessonId,
        })),
    [words, lesson.lessonId]
  );

  if (quizOpen && quizList.length > 0) {
    return (
      <KidsVocabQuiz
        words={quizList}
        distractorPool={quizList.map((w) => ({ word: w.word, chinese: w.chinese }))}
        mediaId={book.mediaId}
        onExit={() => setQuizOpen(false)}
      />
    );
  }

  const current = words[Math.min(idx, Math.max(0, words.length - 1))];
  const isSaved = current ? savedSet.has(String(current.word || '').toLowerCase()) : false;
  const shortLabel = { read: '阅读', dub: '录音', video: '快乐听', words: '单词', exam: '练习' };
  const modeIconKind = { read: 'read', dub: 'mic', video: 'audio', words: 'words', exam: 'exam' };

  return (
    <div className={`kids-root kids-sp-shell kids-wc-shell ${controlsVisible ? '' : 'controls-hidden'}`}>
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <header className="kids-ex-top" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        <div className="kids-sp-bar-left">
          <Link to={`/courses/${book.mediaId}`} className="kids-float-circle" aria-label="返回课程目录">
            <ArrowLeftIcon size={22} />
          </Link>
          <div className="kids-mode-group" role="tablist" aria-label="学习模式">
            {availableModes.map((m) => (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={m.key === 'words'}
                className={`kids-mode-tile ${m.key === 'words' ? 'active' : ''}`}
                onClick={() => onSelectMode(m.key)}
              >
                <KidsStageIcon kind={modeIconKind[m.key] || m.key} size={18} />
                <span>{shortLabel[m.key] || m.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="kids-sp-bar-right">
          {quizList.length >= 2 && (
            <button type="button" className="kids-float-tile primary" onClick={() => setQuizOpen(true)}>
              <SparklesIcon size={17} />
              <span>测词</span>
            </button>
          )}
          <Link to={`/courses/${book.mediaId}/words`} className="kids-float-tile">
            <BookmarkIcon size={17} />
            <span>全书</span>
          </Link>
        </div>
      </header>

      <main className="kids-wc-main" onClick={() => setControlsVisible((v) => !v)}>
        {!current ? (
          <div style={{ color: 'var(--kids-muted)' }}>本课暂无词卡</div>
        ) : (
          <>
            <button
              type="button"
              className="kids-float-circle kids-wc-flip prev"
              disabled={idx <= 0}
              onClick={(e) => { e.stopPropagation(); pokeControls(); setIdx((i) => Math.max(0, i - 1)); }}
              aria-label="上一个词"
            >
              <ArrowLeftIcon size={22} />
            </button>

            <article className="kids-wc-card" onClick={(e) => { e.stopPropagation(); setControlsVisible((v) => !v); }}>
              {(current.picture?.url || current.picture?.fallbackUrl) && (
                <CourseImg src={current.picture.url} fallbackSrc={current.picture.fallbackUrl} alt={current.word} className="kids-wc-pic" />
              )}
              <div className="kids-wc-info">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <strong style={{ fontSize: 28, fontFamily: 'var(--font-en)' }}>{current.word}</strong>
                    <button type="button" className="kids-pill-btn icon-only" style={{ width: 36, minHeight: 36 }} onClick={() => playSound(current.audio)} aria-label="朗读单词">
                      <VolumeIcon size={17} style={{ color: 'var(--kids-blue)' }} />
                    </button>
                  </div>
                  <button type="button" className={`kids-pill-btn ${isSaved ? 'active' : ''}`} style={{ minHeight: 34, padding: '0 10px' }} onClick={() => saveWord(current)}>
                    <HeartIcon size={15} filled={isSaved} />
                    <span>{isSaved ? '已收藏' : '生词本'}</span>
                  </button>
                </div>
                {current.phonetic && <div style={{ fontSize: 13, color: 'var(--kids-muted)' }}>{current.phonetic}</div>}
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--kids-ink)' }}>{String(current.chinese || '').replace(/\r?\n+/g, '；')}</div>
                {current.sample && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--kids-blue)', fontFamily: 'var(--font-en)', fontWeight: 600 }}>
                    <span>{current.sample}</span>
                    {(current.sampleAudio?.url || current.sampleAudio?.fallbackUrl) && (
                      <button type="button" className="kids-pill-btn icon-only" style={{ width: 30, minHeight: 30 }} onClick={() => playSound(current.sampleAudio)} aria-label="朗读例句">
                        <VolumeIcon size={14} style={{ color: 'var(--kids-blue)' }} />
                      </button>
                    )}
                  </div>
                )}
                {current.sampleCn && <div style={{ fontSize: 12, color: 'var(--kids-muted)' }}>{current.sampleCn}</div>}
              </div>
            </article>

            <button
              type="button"
              className="kids-float-circle kids-wc-flip next"
              disabled={idx >= words.length - 1}
              onClick={(e) => { e.stopPropagation(); pokeControls(); setIdx((i) => Math.min(words.length - 1, i + 1)); }}
              aria-label="下一个词"
            >
              <ArrowRightIcon size={22} />
            </button>
          </>
        )}
      </main>

      {words.length > 0 && (
        <footer className="kids-wc-dots">
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--kids-muted)', marginRight: 6 }}>
            {idx + 1} / {words.length}
          </span>
          {words.map((w, i) => (
            <button key={`${w.word}-${i}`} type="button" className={`kids-wc-dot ${i === idx ? 'active' : ''}`} onClick={() => setIdx(i)} aria-label={`第 ${i + 1} 词`} />
          ))}
        </footer>
      )}
    </div>
  );
}
