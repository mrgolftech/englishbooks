import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import CourseImg from '../CourseImg';
import {
  ArrowLeftIcon,
  BookmarkIcon,
  ListMusicIcon,
  SearchIcon,
  SparklesIcon,
} from '../Icons';
import KidsSearchModal from './KidsSearchModal';

export default function KidsCourseBook({
  book,
  chapters = [],
  lessons = [],
  activeChapter,
  onSelectChapter,
  backUrl,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [localFilter, setLocalFilter] = useState('');

  const visibleLessons = useMemo(() => {
    const needle = localFilter.trim().toLowerCase();
    if (!needle) return lessons;
    return lessons.filter((l) => String(l.title || '').toLowerCase().includes(needle) || String(l.seq) === needle);
  }, [lessons, localFilter]);

  const firstExamLesson = useMemo(() => lessons.find((l) => l.hasExam), [lessons]);
  const firstWordsLesson = useMemo(() => lessons.find((l) => l.wordCount > 0), [lessons]);
  const listenLessonId = book.resumeLessonId || lessons[0]?.lessonId || '';
  const totalCount = visibleLessons.length || lessons.length || book.lessonCount || 1;

  return (
    <div className="kids-book-page">
      <header className="kids-book-top">
        <div className="kids-book-left-title">
          <Link to={backUrl} className="kids-back-btn" style={{ padding: '0 10px 0 6px' }} aria-label="返回">
            <ArrowLeftIcon size={20} />
          </Link>
          <h1>{book.title}</h1>
          {localFilter && (
            <button type="button" className="kids-pill-btn" onClick={() => setLocalFilter('')}>
              筛选：{localFilter} ×
            </button>
          )}
        </div>

        <div className="kids-pill-actions">
          {listenLessonId && (
            <Link
              to={`/courses/${book.mediaId}/lessons/${listenLessonId}?autoplay=1&radio=1`}
              className="kids-pill-btn"
            >
              <ListMusicIcon size={16} style={{ color: 'var(--kids-blue)' }} />
              <span>快乐听</span>
            </Link>
          )}
          {firstExamLesson && (
            <Link
              to={`/courses/${book.mediaId}/lessons/${firstExamLesson.lessonId}?mode=exam`}
              className="kids-pill-btn"
            >
              <SparklesIcon size={16} style={{ color: '#f59e0b' }} />
              <span>同步练</span>
            </Link>
          )}
          {firstWordsLesson && (
            <Link
              to={`/courses/${book.mediaId}/words`}
              className="kids-pill-btn"
            >
              <BookmarkIcon size={16} style={{ color: '#ef4444' }} />
              <span>背单词</span>
            </Link>
          )}
          <button
            type="button"
            className="kids-pill-btn icon-only"
            onClick={() => setSearchOpen(true)}
            aria-label="搜索课时"
          >
            <SearchIcon size={17} />
          </button>
        </div>
      </header>

      {chapters.length > 1 && (
        <div className="kids-unit-bar" role="tablist" aria-label="单元切换">
          <button
            type="button"
            className={`kids-unit-pill ${activeChapter === 'all' ? 'active' : ''}`}
            onClick={() => onSelectChapter('all')}
          >
            全部 ({book.lessonCount})
          </button>
          {chapters.map((ch) => (
            <button
              key={ch.chapterId}
              type="button"
              className={`kids-unit-pill ${activeChapter === ch.chapterId ? 'active' : ''}`}
              onClick={() => onSelectChapter(ch.chapterId)}
            >
              {ch.title}
            </button>
          ))}
        </div>
      )}

      <main
        className="kids-lesson-strip"
        aria-label="课时横向卡片列表"
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
          }
        }}
      >
        {visibleLessons.map((l, idx) => {
          const base = `/courses/${book.mediaId}/lessons/${l.lessonId}`;
          const actions = [];
          const primaryMode = l.hasPages ? 'read' : l.hasVideo ? 'video' : 'read';
          actions.push({
            key: 'read',
            label: l.hasPages ? '阅读' : '观看',
            to: `${base}?mode=${primaryMode}`,
            done: Boolean(l.progress?.completed),
          });
          if (l.hasBgAudio) {
            actions.push({ key: 'dub', label: '配音', to: `${base}?mode=dub`, done: false });
          }
          if (l.wordCount > 0) {
            actions.push({ key: 'words', label: '单词', to: `${base}?mode=words`, done: false });
          }
          if (l.hasExam && actions.length < 3) {
            actions.push({ key: 'exam', label: '练习', to: `${base}?mode=exam`, done: false });
          }
          if (l.linkedBookId && actions.length < 3) {
            actions.push({ key: 'linked', label: '精讲', to: `/read/${l.linkedBookId}`, done: false });
          }
          return (
            <article key={l.lessonId} className="kids-lesson-card">
              <span className="kids-lesson-seq">
                {idx + 1}/{totalCount}
              </span>
              <Link to={actions[0].to} className="kids-lesson-cover-wrap">
                <CourseImg src={l.snapshotUrl} fallbackSrc={l.snapshotFallbackUrl} alt={l.title} />
                {l.hasExam && <span className="kids-corner-tag">测评</span>}
              </Link>
              <h2 className="kids-lesson-title" title={l.title}>
                {l.title}
              </h2>
              <div className="kids-lesson-actions">
                {actions.slice(0, 3).map((act) => (
                  <Link key={act.key} to={act.to} className="kids-act-btn">
                    <span>{act.label}</span>
                    {act.done && <span className="kids-act-done">✓</span>}
                  </Link>
                ))}
              </div>
            </article>
          );
        })}
        {!visibleLessons.length && (
          <div style={{ width: '100%', textAlign: 'center', color: 'var(--kids-muted)', fontSize: 14 }}>
            当前筛选条件下暂无课时
          </div>
        )}
      </main>

      <KidsSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        initialScope="current"
        onBookFilter={(kw) => setLocalFilter(kw)}
      />
    </div>
  );
}
