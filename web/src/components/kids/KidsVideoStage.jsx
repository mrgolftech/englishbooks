import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from '../Icons';

const SLEEP_OPTIONS = [0, 10, 20, 30];
const RATES = [0.75, 1, 1.15, 1.25];

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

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
            onWordClick?.(part.replace(/^['’]+|['’]+$/g, ''), text);
          }}
        >
          {part}
        </button>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function KidsVideoStage({
  book,
  lesson,
  availableModes = [],
  onSelectMode,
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
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mediaSrc, setMediaSrc] = useState('');
  const [controlsVisible, setControlsVisible] = useState(true);

  const mediaRef = useRef(null);
  const sleepTimerRef = useRef(null);
  const hideTimerRef = useRef(null);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, 3800);
  }, []);

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (playing) {
      scheduleHideControls();
    } else if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
    }
  }, [playing, scheduleHideControls]);

  useEffect(() => {
    if (!audioOnly) return undefined;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (playing && controlsVisible) {
      scheduleHideControls();
    }
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [audioOnly, playing, controlsVisible, scheduleHideControls]);

  useEffect(() => {
    const primary = audioOnly
      ? lesson.audio?.url || lesson.audio?.fallbackUrl || ''
      : lesson.video?.url || lesson.video?.fallbackUrl || '';
    setMediaSrc(primary);
    setCurTime(0);
    setDuration(0);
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
    return () => { if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current); };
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

  const srt = lesson.srt || [];
  const lyricLines = srt.length > 0
    ? srt
    : (lesson.pages || [])
        .filter((p) => p.en)
        .map((p, idx) => ({ start: typeof p.start === 'number' ? p.start : idx * 4, end: typeof p.end === 'number' ? p.end : (idx + 1) * 4, en: p.en, cn: p.cn || '' }));
  const activeIdx = lyricLines.findIndex((c) => curTime >= c.start && curTime <= c.end + 0.15);
  const activeCue = activeIdx >= 0 ? lyricLines[activeIdx] : null;
  const lyricsBoxRef = useRef(null);
  const activeLineRef = useRef(null);
  const shortLabel = { read: '阅读', dub: '配音', video: isSongMode ? '儿歌' : '动画', words: '单词', exam: '练习' };

  useEffect(() => {
    const box = lyricsBoxRef.current;
    const line = activeLineRef.current;
    if (audioOnly && box && line) {
      const targetTop = line.offsetTop - box.clientHeight / 2 + line.clientHeight / 2;
      box.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [audioOnly, activeIdx]);

  if (audioOnly) {
    const coverSrc = lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || book.coverUrl || '';
    const toggleControls = () => {
      setControlsVisible((v) => {
        const next = !v;
        if (next && playing) scheduleHideControls();
        else if (!next && hideTimerRef.current) clearTimeout(hideTimerRef.current);
        return next;
      });
    };
    return (
      <div className={`kids-root ncm-shell ${controlsVisible ? '' : 'controls-hidden'}`}>
        <div className="ncm-bg" aria-hidden="true">
          {coverSrc && <img src={coverSrc} alt="" referrerPolicy="no-referrer" />}
        </div>
        <audio
          ref={mediaRef}
          src={mediaSrc}
          autoPlay={autoPlayOnLoad}
          referrerPolicy="no-referrer"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
          onEnded={handleEnded}
          onError={handleError}
        />

        <header className="ncm-top" onClick={(e) => { e.stopPropagation(); bumpControls(); }}>
          <div className="kids-sp-bar-left">
            <Link to={`/courses/${book.mediaId}`} className="ncm-glass-btn">
              <ArrowLeftIcon size={15} />
              <span>目录</span>
            </Link>
            {availableModes.filter((m) => m.key !== 'video').map((m) => (
              <button key={m.key} type="button" className="ncm-glass-btn" onClick={() => onSelectMode(m.key)}>
                {shortLabel[m.key] || m.label}
              </button>
            ))}
            {canVideo && (
              <button type="button" className="ncm-glass-btn" onClick={() => setAudioOnly(false)}>
                切视频
              </button>
            )}
          </div>
          <div className="kids-sp-bar-right">
            <button type="button" className={`ncm-glass-btn ${autoNext ? 'active' : ''}`} onClick={() => setAutoNext((v) => !v)}>
              连播
            </button>
            <button
              type="button"
              className={`ncm-glass-btn ${sleepMins > 0 ? 'active' : ''}`}
              onClick={() => setSleepMins((m) => SLEEP_OPTIONS[(SLEEP_OPTIONS.indexOf(m) + 1) % SLEEP_OPTIONS.length])}
            >
              <ClockIcon size={13} /> {sleepMins > 0 ? `${sleepMins}分` : '定时'}
            </button>
            <button type="button" className="ncm-glass-btn" onClick={() => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length])}>
              {rate}×
            </button>
            {lyricLines.length > 0 && (
              <button type="button" className={`ncm-glass-btn ${captionMode !== 'off' ? 'active' : ''}`} onClick={() => setCaptionMode((m) => (m === 'bilingual' ? 'en' : m === 'en' ? 'off' : 'bilingual'))}>
                {captionMode === 'bilingual' ? '双语' : captionMode === 'en' ? '英文' : '纯享'}
              </button>
            )}
          </div>
        </header>

        <main className="ncm-body" onClick={toggleControls}>
          <div
            className="ncm-disc-col"
            onClick={(e) => {
              e.stopPropagation();
              bumpControls();
              togglePlay();
            }}
          >
            <div className="ncm-vinyl-wrap">
              <svg
                className={`ncm-arm-svg ${playing ? 'playing' : ''}`}
                viewBox="0 0 96 108"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="ncmArmMetal" x1="14" y1="14" x2="74" y2="76" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#d8cfc3" />
                    <stop offset="55%" stopColor="#a79c8e" />
                    <stop offset="100%" stopColor="#776d61" />
                  </linearGradient>
                </defs>
                <path
                  d="M14 14 L63 45 L71 70"
                  stroke="url(#ncmArmMetal)"
                  strokeWidth="4.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x="64"
                  y="65"
                  width="12"
                  height="18"
                  rx="3"
                  transform="rotate(-16 70 74)"
                  fill="#2c2927"
                  stroke="#e7dfd3"
                  strokeWidth="1.6"
                />
                <circle cx="71" cy="77" r="2.2" fill="#e56a2c" />
                <circle cx="14" cy="14" r="10.5" fill="#fffaf3" stroke="#cbbba6" strokeWidth="1.6" />
                <circle cx="14" cy="14" r="4.5" fill="#8b7f72" />
              </svg>
              <div className="ncm-disc-ring">
                <div className={`ncm-disc ${playing ? 'playing' : ''}`}>
                  {coverSrc && <img src={coverSrc} alt={lesson.title} className="ncm-disc-cover" referrerPolicy="no-referrer" />}
                </div>
              </div>
            </div>
          </div>

          <div className="ncm-lyric-col">
            <div>
              <h1 className="ncm-track-title">{String(lesson.seq).padStart(2, '0')}. {lesson.title}</h1>
              <div className="ncm-track-sub">{book.title} · 快乐听磨耳朵</div>
            </div>
            <div ref={lyricsBoxRef} className="ncm-lyrics" aria-label="同步歌词">
              {lyricLines.length > 0 && captionMode !== 'off' ? (
                lyricLines.map((line, i) => {
                  const isAct = i === activeIdx;
                  return (
                    <button
                      key={`${line.start}-${i}`}
                      ref={isAct ? activeLineRef : undefined}
                      type="button"
                      className={`ncm-line ${isAct ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (mediaRef.current && typeof line.start === 'number') {
                          mediaRef.current.currentTime = line.start;
                          setCurTime(line.start);
                          if (mediaRef.current.paused) togglePlay();
                        }
                      }}
                    >
                      <span className="ncm-line-en">{renderSrtWords(line.en, onWordClick)}</span>
                      {captionMode === 'bilingual' && line.cn && <span className="ncm-line-cn">{line.cn}</span>}
                    </button>
                  );
                })
              ) : (
                <div style={{ margin: 'auto 0', color: 'var(--kids-muted)', fontSize: 13.5, lineHeight: 1.7 }}>
                  <div>纯音频磨耳朵播放中</div>
                  <div style={{ fontSize: 12, opacity: 0.82 }}>轻触唱片暂停/播放，轻触空白处显隐按键</div>
                </div>
              )}
            </div>
          </div>
        </main>

        <footer className="ncm-foot" onClick={(e) => { e.stopPropagation(); bumpControls(); }}>
          <div className="ncm-prog-row">
            <span style={{ minWidth: 34 }}>{fmtTime(curTime)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={0.2}
              value={Math.min(curTime, Math.max(1, duration))}
              onChange={(e) => {
                bumpControls();
                const t = Number(e.target.value);
                if (mediaRef.current) mediaRef.current.currentTime = t;
                setCurTime(t);
              }}
              style={{ flex: 1, accentColor: '#e56a2c', height: 4 }}
              aria-label="播放进度"
            />
            <span style={{ minWidth: 34, textAlign: 'right' }}>{fmtTime(duration)}</span>
          </div>
          <div className="ncm-ctrl-row">
            <button type="button" className={`ncm-icon-btn ${loopOne ? 'active' : ''}`} onClick={() => setLoopOne((v) => !v)} aria-label="单曲循环">
              <RepeatIcon size={17} />
            </button>
            <button
              type="button"
              className="ncm-icon-btn"
              disabled={!prevLesson}
              onClick={() => prevLesson && onNavigateLesson?.(prevLesson.lessonId, { autoplay: true, radio: isSongMode })}
              aria-label="上一集"
            >
              <SkipBackIcon size={18} />
            </button>
            <button type="button" className="ncm-play-btn" onClick={togglePlay} aria-label={playing ? '暂停' : '播放'}>
              {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
            </button>
            <button
              type="button"
              className="ncm-icon-btn"
              disabled={!nextLesson}
              onClick={() => nextLesson && onNavigateLesson?.(nextLesson.lessonId, { autoplay: true, radio: isSongMode })}
              aria-label="下一集"
            >
              <SkipForwardIcon size={18} />
            </button>
            <button
              type="button"
              className={`ncm-icon-btn ${sleepMins > 0 ? 'active' : ''}`}
              onClick={() => setSleepMins((m) => SLEEP_OPTIONS[(SLEEP_OPTIONS.indexOf(m) + 1) % SLEEP_OPTIONS.length])}
              aria-label="定时关闭"
            >
              <ClockIcon size={17} />
            </button>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="kids-root kids-sp-shell">
      <header className="kids-sp-bar">
        <div className="kids-sp-bar-left">
          <Link to={`/courses/${book.mediaId}`} className="kids-back-btn">
            <ArrowLeftIcon size={17} />
            <span>目录</span>
          </Link>
          <span className="kids-sp-title">{String(lesson.seq).padStart(2, '0')}. {lesson.title}</span>
          {availableModes.length > 1 && (
            <div className="kids-sp-modes">
              {availableModes.map((m) => (
                <button key={m.key} type="button" className={`kids-sp-mode-btn ${m.key === 'video' ? 'active' : ''}`} onClick={() => onSelectMode(m.key)}>
                  {shortLabel[m.key] || m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="kids-sp-bar-right">
          {canVideo && canAudioOnly && (
            <button type="button" className={`kids-sp-mode-btn ${audioOnly ? 'active' : ''}`} onClick={() => setAudioOnly((v) => !v)}>
              {audioOnly ? '视频' : '熏听'}
            </button>
          )}
          <button type="button" className={`kids-sp-mode-btn ${autoNext ? 'active' : ''}`} onClick={() => setAutoNext((v) => !v)}>
            连播
          </button>
          <button type="button" className={`kids-sp-mode-btn ${loopOne ? 'active' : ''}`} onClick={() => setLoopOne((v) => !v)}>
            <RepeatIcon size={13} /> 循环
          </button>
          <button
            type="button"
            className={`kids-sp-mode-btn ${sleepMins > 0 ? 'active' : ''}`}
            onClick={() => setSleepMins((m) => SLEEP_OPTIONS[(SLEEP_OPTIONS.indexOf(m) + 1) % SLEEP_OPTIONS.length])}
          >
            <ClockIcon size={13} /> {sleepMins > 0 ? `${sleepMins}分` : '定时'}
          </button>
          <button type="button" className="kids-sp-mode-btn" onClick={() => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length])}>
            {rate}×
          </button>
          {srt.length > 0 && (
            <button type="button" className={`kids-sp-mode-btn ${captionMode !== 'off' ? 'active' : ''}`} onClick={() => setCaptionMode((m) => (m === 'bilingual' ? 'en' : m === 'en' ? 'off' : 'bilingual'))}>
              {captionMode === 'bilingual' ? '双语' : captionMode === 'en' ? '英文' : '关字幕'}
            </button>
          )}
        </div>
      </header>

      <main className="kids-vid-stage">
        {audioOnly ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: 16, color: '#fff' }}>
            <img
              src={lesson.snapshot?.url || lesson.snapshot?.fallbackUrl}
              alt={lesson.title}
              referrerPolicy="no-referrer"
              style={{ width: 170, height: 128, objectFit: 'cover', borderRadius: 16 }}
            />
            <div>
              <div style={{ fontSize: 18, fontWeight: 800 }}>{lesson.title}</div>
              <div style={{ fontSize: 13, opacity: 0.78, marginTop: 4 }}>{book.title} · 纯音频磨耳朵模式</div>
            </div>
            <audio
              ref={mediaRef}
              src={mediaSrc}
              autoPlay={autoPlayOnLoad}
              referrerPolicy="no-referrer"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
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
            playsInline
            autoPlay={autoPlayOnLoad}
            referrerPolicy="no-referrer"
            className="kids-vid-el"
            onClick={togglePlay}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
            onEnded={handleEnded}
            onError={handleError}
          />
        )}

        {activeCue && captionMode !== 'off' && (
          <div className="kids-vid-sub-overlay">
            {activeCue.en && <div style={{ fontSize: 15, fontWeight: 700 }}>{renderSrtWords(activeCue.en, onWordClick)}</div>}
            {captionMode === 'bilingual' && activeCue.cn && <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>{activeCue.cn}</div>}
          </div>
        )}
      </main>

      <footer className="kids-vid-foot">
        <button
          type="button"
          className="kids-pill-btn"
          style={{ minHeight: 34, padding: '0 10px' }}
          disabled={!prevLesson}
          onClick={() => prevLesson && onNavigateLesson?.(prevLesson.lessonId, { autoplay: true, radio: isSongMode })}
        >
          <SkipBackIcon size={15} /> 上一集
        </button>
        <button type="button" className="kids-pill-btn active" style={{ minHeight: 34, padding: '0 14px' }} onClick={togglePlay}>
          {playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
          <span>{playing ? '暂停' : '播放'}</span>
        </button>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--kids-muted)', minWidth: 38 }}>{fmtTime(curTime)}</span>
        <input
          type="range"
          min={0}
          max={Math.max(1, duration)}
          step={0.2}
          value={Math.min(curTime, Math.max(1, duration))}
          onChange={(e) => {
            const t = Number(e.target.value);
            if (mediaRef.current) mediaRef.current.currentTime = t;
            setCurTime(t);
          }}
          style={{ flex: 1, accentColor: 'var(--kids-blue)' }}
          aria-label="播放进度"
        />
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--kids-muted)', minWidth: 38 }}>{fmtTime(duration)}</span>
        <button
          type="button"
          className="kids-pill-btn"
          style={{ minHeight: 34, padding: '0 10px' }}
          disabled={!nextLesson}
          onClick={() => nextLesson && onNavigateLesson?.(nextLesson.lessonId, { autoplay: true, radio: isSongMode })}
        >
          下一集 <SkipForwardIcon size={15} />
        </button>
      </footer>
    </div>
  );
}
