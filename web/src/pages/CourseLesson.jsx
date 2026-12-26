import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookmarkIcon,
  BookOpenIcon,
  CheckCircleIcon,
  FilmIcon,
  MicIcon,
  MusicIcon,
} from '../components/Icons';
import CourseDubbingStage from '../components/course/CourseDubbingStage';
import CourseExamStage from '../components/course/CourseExamStage';
import CourseReaderStage from '../components/course/CourseReaderStage';
import CourseVideoStage from '../components/course/CourseVideoStage';
import CourseWordsPanel from '../components/course/CourseWordsPanel';
import KidsCourseReader from '../components/kids/KidsCourseReader';
import KidsDubbingStage from '../components/kids/KidsDubbingStage';
import KidsLessonExamStage from '../components/kids/KidsLessonExamStage';
import KidsLessonWordsStage from '../components/kids/KidsLessonWordsStage';
import KidsVideoStage from '../components/kids/KidsVideoStage';
import WordLookupModal from '../components/reader/WordLookupModal';
import { useViewport } from '../hooks/useViewport';
import './CourseLesson.css';

export default function CourseLesson() {
  const { mediaId, lessonId } = useParams();
  const { isKidsLandscape } = useViewport();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const autoPlayFlag = searchParams.get('autoplay') === '1';
  const radioFlag = searchParams.get('radio') === '1';
  const requestedMode = searchParams.get('mode') || '';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('read');
  const [wordQuery, setWordQuery] = useState(null);
  const startTsRef = useRef(Date.now());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    startTsRef.current = Date.now();
    apiFetch(`/api/courses/lessons/${encodeURIComponent(lessonId || '')}`)
      .then((res) => {
        if (!active) return;
        setData(res);
        const l = res.lesson;
        const isSong = res.book?.sectionSlug === 'songs';
        const isDub = res.book?.sectionSlug === 'dubbing' || (l.hasBgAudio && (l.dubbingTimeline || []).length > 0);
        if (requestedMode === 'words' && (l.words || []).length > 0) {
          setMode('words');
        } else if (requestedMode === 'exam' && l.hasExam) {
          setMode('exam');
        } else if (requestedMode === 'dub' && l.hasVideo && l.hasBgAudio) {
          setMode('dub');
        } else if (requestedMode === 'video' && (l.hasVideo || l.hasAudio)) {
          setMode('video');
        } else if (requestedMode === 'read' && l.hasPages) {
          setMode('read');
        } else if (isDub && l.hasVideo) {
          setMode('dub');
        } else if ((radioFlag || isSong) && (l.hasVideo || l.hasAudio)) {
          setMode('video');
        } else if (l.hasPages && (!l.hasVideo || res.book?.sectionSlug === 'readers')) {
          setMode('read');
        } else if (l.hasVideo) {
          setMode('video');
        } else {
          setMode('read');
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载课时失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lessonId, radioFlag, requestedMode]);

  const reportProgress = useCallback(
    (patch) => {
      if (!lessonId) return;
      const now = Date.now();
      const deltaSec = Math.min(600, Math.max(0, Math.round((now - startTsRef.current) / 1000)));
      startTsRef.current = now;
      apiFetch(`/api/user/course-progress/${encodeURIComponent(lessonId)}`, {
        method: 'PUT',
        body: { ...patch, durationDeltaSec: deltaSec },
      }).catch(() => {});
    },
    [lessonId]
  );

  const handleNavigateLesson = useCallback(
    (targetLessonId, opts = {}) => {
      const qs = new URLSearchParams();
      if (opts.autoplay) qs.set('autoplay', '1');
      if (opts.radio) qs.set('radio', '1');
      const suf = qs.toString() ? `?${qs.toString()}` : '';
      navigate(`/courses/${mediaId}/lessons/${targetLessonId}${suf}`);
    },
    [mediaId, navigate]
  );

  const availableModes = useMemo(() => {
    const l = data?.lesson;
    if (!l) return [];
    const list = [];
    if (l.hasPages) list.push({ key: 'read', label: l.hasPointReads ? '绘本点读' : '绘本阅读', icon: BookOpenIcon });
    if (l.hasBgAudio && (l.dubbingTimeline || []).length > 0) {
      list.push({ key: 'dub', label: '趣味配音', icon: MicIcon });
    }
    if (l.hasVideo || (data.book?.sectionSlug === 'songs' && l.hasAudio)) {
      list.push({
        key: 'video',
        label: data.book?.sectionSlug === 'songs' ? '儿歌连播' : '看动画',
        icon: data.book?.sectionSlug === 'songs' ? MusicIcon : FilmIcon,
      });
    }
    if ((l.words || []).length > 0) {
      list.push({ key: 'words', label: `词卡 (${l.words.length})`, icon: BookmarkIcon });
    }
    if (l.hasExam) {
      list.push({ key: 'exam', label: `测验 (${l.examQuestionCount})`, icon: CheckCircleIcon });
    }
    return list;
  }, [data]);

  if (loading && !data) {
    return (
      <div className={isKidsLandscape ? 'kids-root kids-loading-screen' : 'cl-shell lr-loading-box'} role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载课时…</span>
      </div>
    );
  }
  if (error || !data?.lesson) {
    return (
      <div className="cl-shell">
        <div className="cl-body">
          <div className="cl-stage-card">
            <p>{error || '课时不存在'}</p>
            <Link to={`/courses/${mediaId || ''}`} className="btn-secondary">返回课程目录</Link>
          </div>
        </div>
      </div>
    );
  }

  const { book, lesson, progress, prevLesson, nextLesson } = data;
  const isSongSection = book.sectionSlug === 'songs';

  if (isKidsLandscape) {
    return (
      <>
        {mode === 'words' ? (
          <KidsLessonWordsStage
            book={book}
            lesson={lesson}
            availableModes={availableModes}
            onSelectMode={setMode}
          />
        ) : mode === 'exam' ? (
          <KidsLessonExamStage
            book={book}
            lesson={lesson}
            availableModes={availableModes}
            onSelectMode={setMode}
          />
        ) : mode === 'dub' ? (
          <KidsDubbingStage
            book={book}
            lesson={lesson}
            availableModes={availableModes}
            onSelectMode={setMode}
            onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
            onProgress={reportProgress}
          />
        ) : mode === 'read' && lesson.hasPages ? (
          <KidsCourseReader
            book={book}
            lesson={lesson}
            initialPage={progress?.lastPage || 0}
            availableModes={availableModes}
            activeMode={mode}
            onSelectMode={setMode}
            prevLesson={prevLesson}
            nextLesson={nextLesson}
            onNavigateLesson={handleNavigateLesson}
            onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
            onProgress={reportProgress}
          />
        ) : (
          <KidsVideoStage
            book={book}
            lesson={lesson}
            availableModes={availableModes}
            onSelectMode={setMode}
            isSongMode={isSongSection || radioFlag}
            autoPlayOnLoad={autoPlayFlag}
            prevLesson={prevLesson}
            nextLesson={nextLesson}
            onNavigateLesson={handleNavigateLesson}
            onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
            onProgress={reportProgress}
          />
        )}
        <WordLookupModal
          query={wordQuery}
          bookId={lesson.linkedBookId || undefined}
          courseMediaId={book.mediaId}
          courseLessonId={lesson.lessonId}
          onClose={() => setWordQuery(null)}
        />
      </>
    );
  }

  return (
    <div className={`cl-shell ${isKidsLandscape ? 'kids-root' : ''}`}>
      <header className={isKidsLandscape ? 'kids-sub-header' : 'cl-topbar'}>
        <div className="cl-top-left">
          <Link to={`/courses/${book.mediaId}`} className={isKidsLandscape ? 'kids-back-btn' : 'btn-secondary btn-sm'}>
            <ArrowLeftIcon size={16} />
            <span>目录</span>
          </Link>
          <div className="cl-title-wrap">
            <span className="cl-title">{String(lesson.seq).padStart(2, '0')}. {lesson.title}</span>
            {!isKidsLandscape && <span className="cl-sub">{book.title}</span>}
          </div>
        </div>

        <div className="course-filter-bar">
          {availableModes.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.key}
                type="button"
                className={`course-tab-btn ${mode === m.key ? 'active' : ''}`}
                onClick={() => setMode(m.key)}
              >
                <Icon size={15} />
                <span>{m.label}</span>
              </button>
            );
          })}
          {lesson.linkedBookId && (
            <Link
              to={`/read/${lesson.linkedBookId}`}
              state={{ backTo: `/courses/${book.mediaId}/lessons/${lesson.lessonId}` }}
              className="btn-secondary btn-sm"
            >
              精讲精读
            </Link>
          )}
        </div>

        <div className="cl-top-right">
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={!prevLesson}
            onClick={() => prevLesson && handleNavigateLesson(prevLesson.lessonId)}
          >
            <ArrowLeftIcon size={15} /> 上一课
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={!nextLesson}
            onClick={() => nextLesson && handleNavigateLesson(nextLesson.lessonId)}
          >
            下一课 <ArrowRightIcon size={15} />
          </button>
        </div>
      </header>

      <main className="cl-body">
        {mode === 'words' ? (
          <CourseWordsPanel words={lesson.words} mediaId={book.mediaId} lessonId={lesson.lessonId} />
        ) : mode === 'exam' ? (
          <CourseExamStage lessonId={lesson.lessonId} />
        ) : mode === 'dub' ? (
          <CourseDubbingStage
            lesson={lesson}
            onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
            onProgress={reportProgress}
          />
        ) : mode === 'read' && lesson.hasPages ? (
          <CourseReaderStage
            lesson={lesson}
            initialPage={progress?.lastPage || 0}
            onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
            onProgress={reportProgress}
          />
        ) : (
          <CourseVideoStage
            lesson={lesson}
            isSongMode={isSongSection || radioFlag}
            autoPlayOnLoad={autoPlayFlag}
            prevLesson={prevLesson}
            nextLesson={nextLesson}
            onNavigateLesson={handleNavigateLesson}
            onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
            onProgress={reportProgress}
          />
        )}
      </main>

      <WordLookupModal
        query={wordQuery}
        bookId={lesson.linkedBookId || undefined}
        courseMediaId={book.mediaId}
        courseLessonId={lesson.lessonId}
        onClose={() => setWordQuery(null)}
      />
    </div>
  );
}
