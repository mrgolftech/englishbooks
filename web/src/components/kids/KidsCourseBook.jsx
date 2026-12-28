import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLessonCapabilities } from '../../lib/courseCapabilities';
import { cleanLessonTitle } from '../../lib/kidText';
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
  const firstAudioLesson = useMemo(() => lessons.find((l) => l.hasAudio), [lessons]);
  const firstVideoLesson = useMemo(() => lessons.find((l) => l.hasVideo), [lessons]);
  const listenLessonId = firstAudioLesson
    ? (lessons.some((l) => l.lessonId === book.resumeLessonId && l.hasAudio) ? book.resumeLessonId : firstAudioLesson.lessonId)
    : '';
  const watchLessonId = !listenLessonId && firstVideoLesson
    ? (lessons.some((l) => l.lessonId === book.resumeLessonId && l.hasVideo) ? book.resumeLessonId : firstVideoLesson.lessonId)
    : '';
  const totalCount = visibleLessons.length || lessons.length || book.lessonCount || 1;
  const hasIdenticalCovers = useMemo(() => {
    if (lessons.length < 3) return false;
    const uniq = new Set(lessons.slice(0, 12).map((l) => l.snapshotUrl).filter(Boolean));
    return uniq.size <= 1;
  }, [lessons]);
  const coverPalette = [
    ['#fff3e6', '#ffdfb8', '#c24f16'],
    ['#e8f6ff', '#c9e8ff', '#0369a1'],
    ['#ecfdf3', '#c7f5dc', '#15803d'],
    ['#f5efff', '#e1d1ff', '#6d28d9'],
    ['#fff0f5', '#ffd4e3', '#be185d'],
    ['#fffbe6', '#ffeda6', '#a16207'],
  ];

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
          {listenLessonId ? (
            <Link
              to={`/courses/${book.mediaId}/lessons/${listenLessonId}?mode=audio&autoplay=1&radio=1`}
              className="kids-book-tool-btn"
            >
              <KidsStageIcon kind="audio" size={16} />
              <span>快乐听</span>
            </Link>
          ) : watchLessonId ? (
            <Link
              to={`/courses/${book.mediaId}/lessons/${watchLessonId}?mode=video&autoplay=1`}
              className="kids-book-tool-btn"
            >
              <KidsStageIcon kind="video" size={16} />
              <span>连播动画</span>
            </Link>
          ) : null}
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
          const cap = getLessonCapabilities(l);
          const actions = [];
          if (cap.canRead) {
            actions.push({ key: 'read', label: '阅读', iconKind: 'read', to: `${base}?mode=read` });
          } else if (cap.canPointReadSingle) {
            actions.push({ key: 'read', label: '点读', iconKind: 'tap', to: `${base}?mode=read` });
          }
          if (cap.canDub) {
            actions.push({ key: 'dub', label: '配音', iconKind: 'mic', to: `${base}?mode=dub` });
          }
          if (!cap.canOpenReader && cap.canWatch) {
            actions.push({ key: 'video', label: '动画', iconKind: 'video', to: `${base}?mode=video` });
          } else if (!cap.canOpenReader && !cap.canWatch && cap.canListen) {
            actions.push({ key: 'audio', label: '快乐听', iconKind: 'audio', to: `${base}?mode=audio` });
          }
          if (cap.canWords) {
            actions.push({ key: 'words', label: '单词', iconKind: 'words', to: `${base}?mode=words` });
          }
          if (cap.canExam) {
            actions.push({ key: 'exam', label: '练习', iconKind: 'exam', to: `${base}?mode=exam` });
          }
          if (cap.canWatch && !actions.some((a) => a.key === 'video')) {
            actions.push({ key: 'video', label: '动画', iconKind: 'video', to: `${base}?mode=video` });
          }
          if (cap.canListen && !actions.some((a) => a.key === 'audio')) {
            actions.push({ key: 'audio', label: '快乐听', iconKind: 'audio', to: `${base}?mode=audio` });
          }
          if (l.linkedBookId) {
            actions.push({ key: 'linked', label: '精讲', iconKind: 'study', to: `/read/${l.linkedBookId}` });
          }
          if (!actions.length) {
            actions.push({ key: 'fallback', label: '查看', iconKind: 'read', to: base });
          }
          const primaryTo = book.sectionSlug === 'animations' && cap.canWatch
            ? `${base}?mode=video`
            : book.sectionSlug === 'songs' && cap.canListen
              ? `${base}?mode=audio`
              : actions[0].to;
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
              <Link to={primaryTo} className="kids-lesson-cover-wrap">
                {hasIdenticalCovers ? (
                  (() => {
                    const cleanT = cleanLessonTitle(l.title);
                    const words = cleanT.split(/\s+/).filter(Boolean);
                    const keyword = (words.find((w) => w.length >= 3 && !/^abc$/i.test(w)) || words[0] || `#${idx + 1}`).slice(0, 10);
                    const [bg1, bg2, fg] = coverPalette[idx % coverPalette.length];
                    return (
                      <div className="kids-lesson-badge-cover" style={{ background: `linear-gradient(145deg, ${bg1} 0%, ${bg2} 100%)`, color: fg }}>
                        <span className="kids-lesson-big-glyph" style={{ fontSize: 34 }}>{keyword}</span>
                        <span className="kids-lesson-badge-sub">{book.title.replace(/!.*$/, '')} · {String(idx + 1).padStart(2, '0')}</span>
                      </div>
                    );
                  })()
                ) : (
                  <CourseImg src={l.snapshotUrl} fallbackSrc={l.snapshotFallbackUrl} alt={cleanLessonTitle(l.title)} />
                )}
              </Link>
              <h2 className="kids-lesson-title" title={cleanLessonTitle(l.title)}>
                {cleanLessonTitle(l.title)}
              </h2>
              <div className="kids-lesson-actions" style={{ gridTemplateColumns: actions.slice(0, 3).length === 1 ? '1fr' : actions.slice(0, 3).length === 2 ? '1.1fr 1fr' : undefined }}>
                {actions.slice(0, 3).map((act, actIdx) => {
                  const isPrimary = actIdx === 0;
                  const iconKind = isPrimary && act.key === 'read'
                    ? 'read-light'
                    : isPrimary && act.key === 'video'
                      ? 'video-light'
                      : act.iconKind;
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
