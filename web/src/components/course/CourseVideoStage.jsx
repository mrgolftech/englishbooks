import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClockIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from '../Icons';

const SLEEP_OPTIONS = [
  { mins: 0, label: '不定时' },
  { mins: 10, label: '10 分钟' },
  { mins: 20, label: '20 分钟' },
  { mins: 30, label: '30 分钟' },
];

const RATES = [0.75, 1, 1.15, 1.25];

function renderSrtWords(text, onWordClick) {
  if (!text) return null;
  return text.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g).map((part, idx) => {
    if (/^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(part)) {
      return (
        <button
          key={idx}
          type="button"
          className="cl-word-btn"
          onClick={(e) => {
            e.stopPropagation();
            onWordClick(part.replace(/^['’]+|['’]+$/g, ''), text);
          }}
        >
          {part}
        </button>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function CourseVideoStage({
  lesson,
  isSongMode = false,
  autoPlayOnLoad = false,
  prevLesson,
  nextLesson,
  onNavigateLesson,
  onWordClick,
  onProgress,
}) {
  const canAudioOnly = Boolean(lesson.audio?.url || lesson.audio?.fallbackUrl);
  const canVideo = Boolean(lesson.video?.url || lesson.video?.fallbackUrl);
  const [audioOnly, setAudioOnly] = useState(!canVideo && canAudioOnly);
  const [loopOne, setLoopOne] = useState(false);
  const [autoNext, setAutoNext] = useState(isSongMode || autoPlayOnLoad);
  const [sleepMins, setSleepMins] = useState(0);
  const [rate, setRate] = useState(1);
  const [captionMode, setCaptionMode] = useState('bilingual');
  const [curTime, setCurTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mediaSrc, setMediaSrc] = useState('');

  const mediaRef = useRef(null);
  const sleepTimerRef = useRef(null);

  useEffect(() => {
    const primary = audioOnly
      ? lesson.audio?.url || lesson.audio?.fallbackUrl || ''
      : lesson.video?.url || lesson.video?.fallbackUrl || '';
    setMediaSrc(primary);
    setCurTime(0);
    setPlaying(false);
  }, [lesson.lessonId, audioOnly, lesson.audio, lesson.video]);

  useEffect(() => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    if (sleepMins > 0) {
      sleepTimerRef.current = setTimeout(() => {
        mediaRef.current?.pause();
        setPlaying(false);
        setSleepMins(0);
      }, sleepMins * 60 * 1000);
    }
    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, [sleepMins]);

  useEffect(() => {
    if (mediaRef.current) mediaRef.current.playbackRate = rate;
  }, [rate]);

  const handleEnded = useCallback(() => {
    setPlaying(false);
    onProgress?.({ lastMode: isSongMode ? 'songs' : 'video', completed: true });
    if (loopOne && mediaRef.current) {
      mediaRef.current.currentTime = 0;
      mediaRef.current.play().then(() => setPlaying(true)).catch(() => {});
      return;
    }
    if (autoNext && nextLesson) {
      onNavigateLesson?.(nextLesson.lessonId, { autoplay: true, radio: isSongMode });
    }
  }, [loopOne, autoNext, nextLesson, isSongMode, onNavigateLesson, onProgress]);

  const handleError = () => {
    const fb = audioOnly ? lesson.audio?.fallbackUrl : lesson.video?.fallbackUrl;
    if (fb && mediaSrc !== fb) setMediaSrc(fb);
  };

  const togglePlay = () => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      el.playbackRate = rate;
      el.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  const seekTo = (sec) => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, sec);
    el.playbackRate = rate;
    el.play().then(() => setPlaying(true)).catch(() => {});
  };

  const srt = lesson.srt || [];
  const activeCueIdx = srt.findIndex((c) => curTime >= c.start && curTime <= c.end + 0.15);

  return (
    <div className="cl-stage-card">
      {audioOnly ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '14px 0' }}>
          <img
            src={lesson.snapshot?.url || lesson.snapshot?.fallbackUrl}
            alt={lesson.title}
            referrerPolicy="no-referrer"
            style={{ width: 220, height: 165, objectFit: 'cover', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)' }}
          />
          <audio
            ref={mediaRef}
            src={mediaSrc}
            controls
            autoPlay={autoPlayOnLoad}
            referrerPolicy="no-referrer"
            style={{ width: '100%', maxWidth: 520 }}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
            onEnded={handleEnded}
            onError={handleError}
          />
        </div>
      ) : (
        <video
          ref={mediaRef}
          src={mediaSrc}
          poster={lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || undefined}
          controls
          playsInline
          autoPlay={autoPlayOnLoad}
          referrerPolicy="no-referrer"
          className="cl-video-el"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
          onEnded={handleEnded}
          onError={handleError}
        />
      )}

      <div className="cl-controls">
        <div className="course-filter-bar">
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={!prevLesson}
            onClick={() => prevLesson && onNavigateLesson?.(prevLesson.lessonId, { autoplay: true, radio: isSongMode })}
          >
            <SkipBackIcon size={15} /> 上一首/集
          </button>
          <button type="button" className="btn-primary btn-sm" onClick={togglePlay}>
            {playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
            <span>{playing ? '暂停' : '播放'}</span>
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={!nextLesson}
            onClick={() => nextLesson && onNavigateLesson?.(nextLesson.lessonId, { autoplay: true, radio: isSongMode })}
          >
            下一首/集 <SkipForwardIcon size={15} />
          </button>
        </div>

        <div className="course-filter-bar">
          {canVideo && canAudioOnly && (
            <button
              type="button"
              className={`course-tab-btn ${audioOnly ? 'active' : ''}`}
              onClick={() => setAudioOnly((v) => !v)}
            >
              {audioOnly ? '切回视频' : '纯音频熏听'}
            </button>
          )}
          <button
            type="button"
            className={`course-tab-btn ${autoNext ? 'active' : ''}`}
            onClick={() => setAutoNext((v) => !v)}
          >
            自动连播
          </button>
          <button
            type="button"
            className={`course-tab-btn ${loopOne ? 'active' : ''}`}
            onClick={() => setLoopOne((v) => !v)}
          >
            <RepeatIcon size={14} /> 单曲循环
          </button>
          <button
            type="button"
            className={`course-tab-btn ${sleepMins > 0 ? 'active' : ''}`}
            onClick={() =>
              setSleepMins((m) => SLEEP_OPTIONS[(SLEEP_OPTIONS.findIndex((o) => o.mins === m) + 1) % SLEEP_OPTIONS.length].mins)
            }
          >
            <ClockIcon size={14} /> {sleepMins > 0 ? `${sleepMins}分停` : '定时关闭'}
          </button>
          <button
            type="button"
            className="course-tab-btn"
            onClick={() => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length])}
          >
            {rate}×
          </button>
          {srt.length > 0 && (
            <button
              type="button"
              className="course-tab-btn"
              onClick={() => setCaptionMode((m) => (m === 'bilingual' ? 'en' : m === 'en' ? 'off' : 'bilingual'))}
            >
              {captionMode === 'bilingual' ? '双语字幕' : captionMode === 'en' ? '仅英文' : '隐藏字幕'}
            </button>
          )}
        </div>
      </div>

      {srt.length > 0 && captionMode !== 'off' && (
        <div className="cl-srt-list" aria-label="双语字幕">
          {srt.map((cue, idx) => (
            <div
              key={cue.seq}
              role="button"
              tabIndex={0}
              className={`cl-srt-row ${idx === activeCueIdx ? 'active' : ''}`}
              onClick={() => seekTo(cue.start)}
              onKeyDown={(e) => e.key === 'Enter' && seekTo(cue.start)}
            >
              {cue.en && <div style={{ fontSize: 15, fontWeight: 600 }}>{renderSrtWords(cue.en, onWordClick)}</div>}
              {captionMode === 'bilingual' && cue.cn && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{cue.cn}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
