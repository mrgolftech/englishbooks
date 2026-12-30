import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { ArrowLeftIcon } from '../components/Icons';
import CourseImg from '../components/CourseImg';
import { KidsStageIcon } from '../components/kids/KidsStageIcons';
import KidsVocabQuiz from '../components/kids/KidsVocabQuiz';
import '../styles/kids/shelf.css';
import '../styles/kids/stages.css';
import '../styles/kids/exam.css';

export default function CourseWordsTrainer() {
  const { mediaId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeChapter, setActiveChapter] = useState('all');
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());
  const [quizWords, setQuizWords] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiFetch(`/api/courses/books/${encodeURIComponent(mediaId || '')}/words`)
      .then((res) => {
        if (!active) return;
        setData(res);
        const firstLesson = (res.lessons || [])[0];
        if (firstLesson) {
          setSelectedKeys(new Set(firstLesson.words.map((w) => `${firstLesson.lessonId}:${w.word.toLowerCase()}`)));
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载教材词库失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mediaId]);

  const visibleLessons = useMemo(() => {
    const list = data?.lessons || [];
    if (activeChapter === 'all') return list;
    return list.filter((l) => l.chapterId === activeChapter);
  }, [data, activeChapter]);

  const selectedList = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const l of data?.lessons || []) {
      for (const w of l.words) {
        const key = `${l.lessonId}:${w.word.toLowerCase()}`;
        if (selectedKeys.has(key) && !seen.has(w.word.toLowerCase())) {
          seen.add(w.word.toLowerCase());
          out.push({ ...w, lessonId: l.lessonId });
        }
      }
    }
    return out;
  }, [data, selectedKeys]);

  const toggleWord = (lessonId, word) => {
    const key = `${lessonId}:${word.toLowerCase()}`;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleLessonAll = (lesson) => {
    const keys = lesson.words.map((w) => `${lesson.lessonId}:${w.word.toLowerCase()}`);
    const allChecked = keys.every((k) => selectedKeys.has(k));
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (allChecked) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  };

  if (quizWords) {
    return (
      <KidsVocabQuiz
        words={quizWords}
        distractorPool={data?.distractorPool || []}
        mediaId={mediaId}
        onExit={() => setQuizWords(null)}
      />
    );
  }

  if (loading) {
    return (
      <div className="kids-root kids-loading-screen" role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载教材词库…</span>
      </div>
    );
  }

  if (error || !data?.book) {
    return (
      <div className="kids-root kids-vocab-page" style={{ justifyContent: 'center', alignItems: 'center', gap: 12 }}>
        <div>{error || '暂无词库'}</div>
        <Link to={`/courses/${mediaId || ''}`} className="kids-pill-btn">返回课程目录</Link>
      </div>
    );
  }

  const chapters = data.chapters || [];

  return (
    <div className="kids-root kids-vocab-page">
      <header className="kids-book-top">
        <div className="kids-book-left-title">
          <Link to={`/courses/${data.book.mediaId}`} className="kids-book-back-circle" aria-label="返回课程目录">
            <ArrowLeftIcon size={20} />
          </Link>
          <div className="kids-book-title-stack">
            <h1>{data.book.title}</h1>
            <span className="kids-book-count-tag">已选 {selectedList.length} 词</span>
          </div>
        </div>
        <button
          type="button"
          className="kids-vocab-start-btn"
          disabled={selectedList.length === 0}
          onClick={() => setQuizWords(selectedList)}
        >
          <KidsStageIcon kind="words-light" size={18} />
          <span>开始练词 ({selectedList.length})</span>
        </button>
      </header>

      {chapters.length > 1 && (
        <div className="kids-unit-bar kids-vocab-unit-bar" role="tablist" aria-label="单元筛选">
          <button
            type="button"
            className={`kids-unit-pill ${activeChapter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveChapter('all')}
          >
            全部单元 ({(data.lessons || []).length}课)
          </button>
          {chapters.map((ch) => {
            const chSelected = (data.lessons || [])
              .filter((l) => l.chapterId === ch.chapterId)
              .reduce((acc, l) => acc + l.words.filter((w) => selectedKeys.has(`${l.lessonId}:${w.word.toLowerCase()}`)).length, 0);
            return (
              <button
                key={ch.chapterId}
                type="button"
                className={`kids-unit-pill ${activeChapter === ch.chapterId ? 'active' : ''}`}
                onClick={() => setActiveChapter(ch.chapterId)}
              >
                <span>{ch.title}</span>
                {chSelected > 0 && <span className="kids-unit-picked-dot">{chSelected}</span>}
              </button>
            );
          })}
          {selectedList.length > 0 && (
            <button
              type="button"
              className="kids-vocab-clear-btn"
              onClick={() => setSelectedKeys(new Set())}
            >
              清空已选
            </button>
          )}
        </div>
      )}

      <div className="kids-vocab-body">
        <section className="kids-vocab-right" aria-label="分课选词">
          {visibleLessons.map((l) => {
            const keys = l.words.map((w) => `${l.lessonId}:${w.word.toLowerCase()}`);
            const allChecked = keys.length > 0 && keys.every((k) => selectedKeys.has(k));
            const collapsed = collapsedIds.has(l.lessonId);
            return (
              <div key={l.lessonId} className="kids-word-group">
                <div className="kids-word-group-head">
                  <div className="kids-word-group-title">
                    {l.snapshotUrl ? (
                      <span className="kids-word-group-thumb">
                        <CourseImg src={l.snapshotUrl} fallbackSrc={l.snapshotFallbackUrl} alt={l.title} />
                      </span>
                    ) : (
                      <KidsStageIcon kind="read" size={18} />
                    )}
                    <span>{l.title}</span>
                    <span className="kids-word-group-cnt">{l.words.length} 词</span>
                  </div>
                  <div className="kids-word-group-ops">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={allChecked}
                      className={`kids-check-btn ${allChecked ? 'checked' : ''}`}
                      onClick={() => toggleLessonAll(l)}
                    >
                      <span className="kids-check-box" aria-hidden="true">
                        {allChecked && (
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                            <path d="M3.2 8.4l3.1 3.1 6.5-6.8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                      <span>全选</span>
                    </button>
                    <button
                      type="button"
                      className="kids-word-collapse-btn"
                      onClick={() =>
                        setCollapsedIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(l.lessonId)) next.delete(l.lessonId);
                          else next.add(l.lessonId);
                          return next;
                        })
                      }
                      aria-label={collapsed ? '展开单词' : '收起单词'}
                    >
                      {collapsed ? '展开 ▾' : '收起 ▴'}
                    </button>
                  </div>
                </div>
                {!collapsed && (
                  <div className="kids-word-pills">
                    {l.words.map((w) => {
                      const key = `${l.lessonId}:${w.word.toLowerCase()}`;
                      const selected = selectedKeys.has(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={selected}
                          className={`kids-word-pill ${selected ? 'selected' : ''}`}
                          onClick={() => toggleWord(l.lessonId, w.word)}
                        >
                          <span>{w.word}</span>
                          {selected && <span className="kids-word-pill-check" aria-hidden="true">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {!visibleLessons.length && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--kids-muted)' }}>当前单元暂无配套词汇</div>
          )}
        </section>
      </div>
    </div>
  );
}
