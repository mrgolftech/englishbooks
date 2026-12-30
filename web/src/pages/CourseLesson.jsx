import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch, prefetchApi } from '../api/client';
import { buildLessonModes, getLessonCapabilities, pickDefaultMode } from '../lib/courseCapabilities';
import { optimizeCdnImg } from '../lib/cdnImg';
import KidsStageTopBar from '../components/kids/KidsStageTopBar';
import WordLookupModal from '../components/reader/WordLookupModal';
import '../styles/kids/shelf.css';
import '../styles/kids/stages.css';

const KidsCourseReader = lazy(() => import('../components/kids/KidsCourseReader'));
const KidsDubbingStage = lazy(() => import('../components/kids/KidsDubbingStage'));
const KidsLessonExamStage = lazy(() => import('../components/kids/KidsLessonExamStage'));
const KidsLessonWordsStage = lazy(() => import('../components/kids/KidsLessonWordsStage'));
const KidsVideoStage = lazy(() => import('../components/kids/KidsVideoStage'));

const stageFallback = (
  <div className="kids-root kids-loading-screen" role="status" aria-live="polite">
    <span className="lr-spinner" aria-hidden="true" />
  </div>
);

export default function CourseLesson() {
  const { mediaId, lessonId } = useParams();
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
        setMode(
          pickDefaultMode(res.lesson, {
            sectionSlug: res.book?.sectionSlug || '',
            radioFlag,
            requestedMode,
          })
        );
        if (res.nextLesson?.lessonId) {
          prefetchApi(`/api/courses/lessons/${encodeURIComponent(res.nextLesson.lessonId)}`);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载课时失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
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
      if (opts.mode) qs.set('mode', opts.mode);
      const suf = qs.toString() ? `?${qs.toString()}` : '';
      navigate(`/courses/${mediaId}/lessons/${targetLessonId}${suf}`);
    },
    [mediaId, navigate]
  );

  const availableModes = useMemo(
    () => (data?.lesson ? buildLessonModes(data.lesson) : []),
    [data]
  );
  const caps = useMemo(() => getLessonCapabilities(data?.lesson), [data]);

  if (loading && !data) {
    return (
      <div className="kids-root kids-loading-screen" role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在加载课时…</span>
      </div>
    );
  }
  if (error || !data?.lesson) {
    return (
      <div className="kids-root kids-loading-screen" role="alert">
        <span>{error || '课时不存在'}</span>
        <Link to={`/courses/${mediaId || ''}`} className="kids-pill-btn">返回课程目录</Link>
      </div>
    );
  }

  const { book, lesson, progress, prevLesson, nextLesson } = data;
  const isSongSection = book.sectionSlug === 'songs';

  return (
    <>
      <Suspense fallback={stageFallback}>
      {mode === 'words' ? (
        <KidsLessonWordsStage book={book} lesson={lesson} availableModes={availableModes} onSelectMode={setMode} />
      ) : mode === 'exam' ? (
        <KidsLessonExamStage book={book} lesson={lesson} availableModes={availableModes} onSelectMode={setMode} />
      ) : mode === 'dub' ? (
        <KidsDubbingStage
          book={book}
          lesson={lesson}
          availableModes={availableModes}
          onSelectMode={setMode}
          onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
          onProgress={reportProgress}
        />
      ) : mode === 'read' && caps.canOpenReader ? (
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
      ) : (mode === 'audio' && caps.canListen) || (mode === 'video' && caps.canWatch) ? (
        <KidsVideoStage
          book={book}
          lesson={lesson}
          initialMode={mode}
          availableModes={availableModes}
          onSelectMode={setMode}
          isSongMode={isSongSection || radioFlag || mode === 'audio'}
          autoPlayOnLoad={autoPlayFlag}
          prevLesson={prevLesson}
          nextLesson={nextLesson}
          onNavigateLesson={handleNavigateLesson}
          onWordClick={(word, contextSentence) => setWordQuery({ word, contextSentence })}
          onProgress={reportProgress}
        />
      ) : (
        <div className="kids-root kids-wc-shell">
          <KidsStageTopBar
            backTo={`/courses/${book.mediaId}`}
            availableModes={availableModes}
            activeMode={mode}
            onSelectMode={setMode}
          />
          <main className="kids-wc-main" style={{ paddingTop: 64 }}>
            {(lesson.pages?.[0]?.imageUrl || lesson.snapshot?.url) ? (
              <img
                src={optimizeCdnImg(lesson.pages?.[0]?.imageUrl || lesson.snapshot?.url, 1280, 86)}
                alt={lesson.title}
                referrerPolicy="no-referrer"
                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 16, boxShadow: '0 8px 24px rgba(84,58,30,0.12)' }}
              />
            ) : (
              <div style={{ color: 'var(--kids-muted)', fontWeight: 700 }}>{lesson.title}</div>
            )}
          </main>
        </div>
      )}
      </Suspense>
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
