import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useStageControls } from '../../hooks/useStageControls';
import { useSwipeNav } from '../../hooks/useSwipeNav';
import { cleanKidMeaning } from '../../lib/kidText';
import CourseImg from '../CourseImg';
import { ArrowLeftIcon, ArrowRightIcon, BookmarkIcon, HeartIcon, SparklesIcon, VolumeIcon } from '../Icons';
import KidsStageTopBar from './KidsStageTopBar';
import KidsVocabQuiz from './KidsVocabQuiz';
import '../../styles/kids/stages.css';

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
  const audioRef = useRef(null);
  const { controlsVisible, pokeControls, toggleControls } = useStageControls({ autoHide: true, delayMs: 3800 });

  const goPrev = () => {
    if (idx <= 0) return;
    pokeControls();
    setIdx((i) => Math.max(0, i - 1));
  };
  const goNext = () => {
    if (idx >= words.length - 1) return;
    pokeControls();
    setIdx((i) => Math.min(words.length - 1, i + 1));
  };
  const swipeHandlers = useSwipeNav({ onPrev: goPrev, onNext: goNext });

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

  return (
    <div
      className={`kids-root kids-sp-shell kids-wc-shell ${controlsVisible ? '' : 'controls-hidden'}`}
      {...swipeHandlers}
    >
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <KidsStageTopBar
        backTo={`/courses/${book.mediaId}`}
        availableModes={availableModes}
        activeMode="words"
        onSelectMode={onSelectMode}
        onInteract={pokeControls}
        right={
          <>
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
          </>
        }
      />

      <main className="kids-wc-main" onClick={toggleControls}>
        {!current ? (
          <div style={{ color: 'var(--kids-muted)' }}>本课暂无词卡</div>
        ) : (
          <>
            <button
              type="button"
              className="kids-float-circle kids-wc-flip prev"
              disabled={idx <= 0}
              onClick={(e) => { e.stopPropagation(); goPrev(); }}
              aria-label="上一个词"
            >
              <ArrowLeftIcon size={22} />
            </button>

            <article className="kids-wc-card" onClick={(e) => { e.stopPropagation(); toggleControls(); }}>
              {(current.picture?.url || current.picture?.fallbackUrl) && (
                <CourseImg src={current.picture.url} fallbackSrc={current.picture.fallbackUrl} alt={current.word} className="kids-wc-pic" />
              )}
              <div className="kids-wc-info">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <strong style={{ fontSize: 28, fontFamily: 'var(--font-en)' }}>{current.word}</strong>
                    <button type="button" className="kids-pill-btn icon-only" style={{ width: 44, minHeight: 44 }} onClick={() => playSound(current.audio)} aria-label="朗读单词">
                      <VolumeIcon size={18} style={{ color: 'var(--kids-blue)' }} />
                    </button>
                  </div>
                  <button type="button" className={`kids-pill-btn ${isSaved ? 'active' : ''}`} style={{ minHeight: 38, padding: '0 12px' }} onClick={() => saveWord(current)}>
                    <HeartIcon size={15} filled={isSaved} />
                    <span>{isSaved ? '已收藏' : '生词本'}</span>
                  </button>
                </div>
                {current.phonetic && <div style={{ fontSize: 13, color: 'var(--kids-muted)' }}>{current.phonetic}</div>}
                {(() => {
                  const km = cleanKidMeaning(current.chinese);
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {km.pos && (
                        <span style={{ padding: '2px 7px', borderRadius: 6, background: '#f3eee6', color: '#7c644b', fontSize: 12, fontWeight: 800, fontFamily: 'var(--font-en)' }}>
                          {km.pos}
                        </span>
                      )}
                      <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--kids-ink)' }}>{km.zh}</span>
                    </div>
                  );
                })()}
                {current.sample && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14.5, color: 'var(--kids-ink)', fontFamily: 'var(--font-en)', fontWeight: 700 }}>
                    <span>
                      {current.sample.split(new RegExp(`(\\b${String(current.word || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\w*\\b)`, 'gi')).map((part, pIdx) =>
                        pIdx % 2 === 1 ? (
                          <strong key={pIdx} style={{ color: 'var(--kids-blue)', fontWeight: 900, background: 'var(--kids-blue-soft)', padding: '0 2px', borderRadius: 4 }}>{part}</strong>
                        ) : (
                          <span key={pIdx}>{part}</span>
                        )
                      )}
                    </span>
                    {(current.sampleAudio?.url || current.sampleAudio?.fallbackUrl) && (
                      <button type="button" className="kids-pill-btn icon-only" style={{ width: 40, minHeight: 40 }} onClick={() => playSound(current.sampleAudio)} aria-label="朗读例句">
                        <VolumeIcon size={16} style={{ color: 'var(--kids-blue)' }} />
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
              onClick={(e) => { e.stopPropagation(); goNext(); }}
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
