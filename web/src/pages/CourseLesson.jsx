import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { BookmarkIcon, BookOpenIcon, CheckCircleIcon, FilmIcon, MicIcon, MusicIcon } from '../components/Icons';
import KidsCourseReader from '../components/kids/KidsCourseReader';
import KidsDubbingStage from '../components/kids/KidsDubbingStage';
import KidsLessonExamStage from '../components/kids/KidsLessonExamStage';
import KidsLessonWordsStage from '../components/kids/KidsLessonWordsStage';
import KidsVideoStage from '../components/kids/KidsVideoStage';
import WordLookupModal from '../components/reader/WordLookupModal';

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
        const l = res.lesson;
        const isSong = res.book?.sectionSlug === 'songs';
        const isDub = res.book?.sectionSlug === 'dubbing' || (l.hasBgAudio && (l.dubbingTimeline || []).length > 0);
        if (requestedMode === 'words' && (l.words || []).length > 0) setMode('words');
        else if (requestedMode === 'exam' && l.hasExam) setMode('exam');
        else if (requestedMode === 'dub' && l.hasVideo && l.hasBgAudio) setMode('dub');
        else if (requestedMode === 'video' && (l.hasVideo || l.hasAudio)) setMode('video');
        else if (requestedMode === 'read' && l.hasPages) setMode('read');
        else if (isDub && l.hasVideo) setMode('dub');
        else if ((radioFlag || isSong) && (l.hasVideo || l.hasAudio)) setMode('video');
        else if (l.hasPages && (!l.hasVideo || res.book?.sectionSlug === 'readers')) setMode('read');
        else if (l.hasVideo) setMode('video');
        else setMode('read');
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
    if (l.hasBgAudio && (l.dubbingTimeline || []).length > 0) list.push({ key: 'dub', label: '趣味配音', icon: MicIcon });
    if (l.hasVideo || (data.book?.sectionSlug === 'songs' && l.hasAudio)) {
      list.push({
        key: 'video',
        label: data.book?.sectionSlug === 'songs' ? '儿歌连播' : '看动画',
        icon: data.book?.sectionSlug === 'songs' ? MusicIcon : FilmIcon,
      });
    }
    if ((l.words || []).length > 0) list.push({ key: 'words', label: `词卡 (${l.words.length})`, icon: BookmarkIcon });
    if (l.hasExam) list.push({ key: 'exam', label: `测验 (${l.examQuestionCount})`, icon: CheckCircleIcon });
    return list;
  }, [data]);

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
