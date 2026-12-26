import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { ArrowLeftIcon, BookOpenIcon } from '../components/Icons';
import KidsVocabQuiz from '../components/kids/KidsVocabQuiz';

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
          <Link to={`/courses/${data.book.mediaId}`} className="kids-back-btn" style={{ padding: '0 10px 0 6px' }} aria-label="返回课程目录">
            <ArrowLeftIcon size={20} />
          </Link>
          <h1>{data.book.title}</h1>
        </div>
        <button
          type="button"
          className="kids-pill-btn active"
          disabled={selectedList.length === 0}
          onClick={() => setQuizWords(selectedList)}
        >
          开始练习 ({selectedList.length})
        </button>
      </header>

      <div className="kids-vocab-body">
        <aside className="kids-vocab-left" aria-label="单元筛选">
          <button
            type="button"
            className={`kids-shelf-nav-item ${activeChapter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveChapter('all')}
          >
            全部单元
          </button>
          {chapters.map((ch) => (
            <button
              key={ch.chapterId}
              type="button"
              className={`kids-shelf-nav-item ${activeChapter === ch.chapterId ? 'active' : ''}`}
              onClick={() => setActiveChapter(ch.chapterId)}
              title={ch.title}
            >
              {ch.title}
            </button>
          ))}
        </aside>

        <section className="kids-vocab-right" aria-label="分课选词">
          {visibleLessons.map((l) => {
            const keys = l.words.map((w) => `${l.lessonId}:${w.word.toLowerCase()}`);
            const allChecked = keys.length > 0 && keys.every((k) => selectedKeys.has(k));
            const collapsed = collapsedIds.has(l.lessonId);
            return (
              <div key={l.lessonId} className="kids-word-group">
                <div className="kids-word-group-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15 }}>
                    <BookOpenIcon size={17} style={{ color: 'var(--kids-blue)' }} />
                    <span>{l.title}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                      <input type="checkbox" checked={allChecked} onChange={() => toggleLessonAll(l)} />
                      <span>全选</span>
                    </label>
                    <button
                      type="button"
                      className="kids-pill-btn icon-only"
                      style={{ width: 30, minHeight: 30 }}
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
                      {collapsed ? '▾' : '▴'}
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
                          className={`kids-word-pill ${selected ? 'selected' : ''}`}
                          onClick={() => toggleWord(l.lessonId, w.word)}
                        >
                          {w.word}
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
