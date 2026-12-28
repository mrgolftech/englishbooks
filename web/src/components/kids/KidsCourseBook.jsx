import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import CourseImg from '../CourseImg';
import {
  ArrowLeftIcon,
  SearchIcon,
} from '../Icons';
import { KidsStageIcon } from './KidsStageIcons';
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
          <Link to={backUrl} className="kids-book-back-circle" aria-label="返回">
            <ArrowLeftIcon size={20} />
          </Link>
          <div className="kids-book-title-stack">
            <h1>{book.title}</h1>
            <span className="kids-book-count-tag">共 {totalCount} 课</span>
          </div>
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
              className="kids-book-tool-btn"
            >
              <KidsStageIcon kind="audio" size={16} />
              <span>快乐听</span>
            </Link>
          )}
          {firstExamLesson && (
            <Link
              to={`/courses/${book.mediaId}/lessons/${firstExamLesson.lessonId}?mode=exam`}
              className="kids-book-tool-btn"
            >
              <KidsStageIcon kind="exam" size={16} />
              <span>同步练</span>
            </Link>
          )}
          {firstWordsLesson && (
            <Link
              to={`/courses/${book.mediaId}/words`}
              className="kids-book-tool-btn"
            >
              <KidsStageIcon kind="words" size={16} />
              <span>背单词</span>
            </Link>
          )}
          <button
            type="button"
            className="kids-book-tool-btn icon-only"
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
          const seqLabel = `${String(idx + 1).padStart(2, '0')} / ${totalCount}`;
          const isCompleted = Boolean(l.progress?.completed);
          return (
            <article key={l.lessonId} className={`kids-lesson-card ${isCompleted ? 'is-done' : ''}`}>
              <div className="kids-lesson-meta">
                <span className="kids-lesson-seq">{seqLabel}</span>
                <div className="kids-lesson-badges">
                  {isCompleted && <span className="kids-lesson-badge done">✓ 已学</span>}
                  {l.hasExam && <span className="kids-lesson-badge exam">含测评</span>}
                </div>
              </div>
              <Link to={actions[0].to} className="kids-lesson-cover-wrap">
                <CourseImg src={l.snapshotUrl} fallbackSrc={l.snapshotFallbackUrl} alt={l.title} />
              </Link>
              <h2 className="kids-lesson-title" title={l.title}>
                {l.title}
              </h2>
              <div className="kids-lesson-actions">
                {actions.slice(0, 3).map((act, actIdx) => {
                  const isPrimary = actIdx === 0;
                  const iconKind = isPrimary
                    ? (l.hasPages ? 'read-light' : 'video-light')
                    : act.key === 'read'
                      ? (l.hasPages ? 'read' : 'video')
                      : act.key === 'linked'
                        ? 'study'
                        : act.key;
                  return (
                    <Link
                      key={act.key}
                      to={act.to}
                      className={`kids-act-btn ${isPrimary ? 'primary' : ''}`}
                    >
                      <KidsStageIcon kind={iconKind} size={15} />
                      <span>{act.label}</span>
                    </Link>
                  );
                })}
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
