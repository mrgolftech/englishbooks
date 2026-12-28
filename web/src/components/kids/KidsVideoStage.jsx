import { useCallback, useEffect, useRef, useState } from 'react';
import { useStageControls } from '../../hooks/useStageControls';
import KidsMediaTransport, { RATES } from './KidsMediaTransport';
import KidsPlaylistDrawer from './KidsPlaylistDrawer';
import { KidsStageIcon } from './KidsStageIcons';
import KidsStageTopBar from './KidsStageTopBar';
import KidsVideoSettingsModal from './KidsVideoSettingsModal';

const SLEEP_OPTIONS = [0, 10, 20, 30, 60];

function fmtCountdown(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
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
  initialMode = '',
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
  const resolvedAudioOnly =
    initialMode === 'audio' ? canAudioOnly : initialMode === 'video' ? !canVideo && canAudioOnly : !canVideo && canAudioOnly;
  const [audioOnly, setAudioOnly] = useState(resolvedAudioOnly);
  const [loopOne, setLoopOne] = useState(false);
  const [autoNext, setAutoNext] = useState(isSongMode || autoPlayOnLoad);
  const [sleepMins, setSleepMins] = useState(0);
  const [sleepRemainSec, setSleepRemainSec] = useState(0);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rate, setRate] = useState(1);
  const [captionMode, setCaptionMode] = useState('bilingual');
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mediaSrc, setMediaSrc] = useState('');

  const shellRef = useRef(null);
  const mediaRef = useRef(null);
  const {
    controlsVisible,
    pokeControls,
    toggleControls,
    toastMsg,
    showToast,
  } = useStageControls({
    autoHide: playing && !playlistOpen && !settingsOpen,
    delayMs: 3800,
  });

  useEffect(() => {
    setAudioOnly(resolvedAudioOnly);
  }, [resolvedAudioOnly, lesson.lessonId]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = shellRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    } else if (el.requestFullscreen) {
      el.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {
        setIsFullscreen((v) => !v);
      });
    } else {
      setIsFullscreen((v) => !v);
    }
  }, []);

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
    if (sleepMins <= 0) {
      setSleepRemainSec(0);
      return undefined;
    }
    setSleepRemainSec(sleepMins * 60);
    const id = setInterval(() => {
      setSleepRemainSec((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          mediaRef.current?.pause();
          setPlaying(false);
          setSleepMins(0);
          showToast('定时时间到，已自动暂停');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [sleepMins, showToast]);

  const toggleLoop = useCallback(() => {
    setLoopOne((v) => {
      const next = !v;
      setAutoNext(!next);
      showToast(next ? '已切换为：单曲循环' : '已切换为：列表循环');
      return next;
    });
  }, [showToast]);

  const cycleSleep = useCallback(() => {
    const next = SLEEP_OPTIONS[(SLEEP_OPTIONS.indexOf(sleepMins) + 1) % SLEEP_OPTIONS.length];
    setSleepMins(next);
    showToast(next > 0 ? `将在 ${next} 分钟后暂停` : '已取消定时关闭');
  }, [sleepMins, showToast]);

  const cycleCaption = useCallback(() => {
    setCaptionMode((m) => (m === 'bilingual' ? 'en' : m === 'en' ? 'off' : 'bilingual'));
  }, []);

  const cycleRate = useCallback(() => {
    setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length]);
  }, []);

  const handleModeSwitch = useCallback(
    (key) => {
      if (key === 'audio' && canAudioOnly) {
        setAudioOnly(true);
        onSelectMode?.('audio');
      } else if (key === 'video' && canVideo) {
        setAudioOnly(false);
        onSelectMode?.('video');
      } else {
        onSelectMode?.(key);
      }
    },
    [canAudioOnly, canVideo, onSelectMode]
  );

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
  const hasCaptions = lyricLines.length > 0;
  const navModeArg = audioOnly ? 'audio' : 'video';

  useEffect(() => {
    const box = lyricsBoxRef.current;
    const line = activeLineRef.current;
    if (audioOnly && box && line) {
      const targetTop = line.offsetTop - box.clientHeight / 2 + line.clientHeight / 2;
      box.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [audioOnly, activeIdx]);

  const topRightControls = audioOnly ? (
    <>
      {hasCaptions && (
        <button
          type="button"
          className={`kids-float-tile ${captionMode !== 'off' ? 'active' : ''}`}
          onClick={cycleCaption}
        >
          <KidsStageIcon kind="bilingual" size={18} />
          <span>{captionMode === 'bilingual' ? '双语' : captionMode === 'en' ? '英文' : '纯享'}</span>
        </button>
      )}
      <button
        type="button"
        className={`kids-float-tile ${sleepMins > 0 ? 'active' : ''}`}
        onClick={cycleSleep}
      >
        <KidsStageIcon kind="clock" size={18} />
        <span className={sleepMins > 0 ? 'ncm-sleep-val' : ''}>
          {sleepMins > 0 ? fmtCountdown(sleepRemainSec) : '定时'}
        </span>
      </button>
      <button
        type="button"
        className={`kids-float-tile ${playlistOpen ? 'active' : ''}`}
        onClick={() => setPlaylistOpen(true)}
        aria-label="播放列表"
      >
        <KidsStageIcon kind="queue" size={18} />
        <span>列表</span>
      </button>
    </>
  ) : (
    <>
      <button
        type="button"
        className={`kids-float-tile ${playlistOpen ? 'active' : ''}`}
        onClick={() => setPlaylistOpen(true)}
        aria-label="播放列表"
      >
        <KidsStageIcon kind="queue" size={18} />
        <span>列表</span>
      </button>
      <button
        type="button"
        className={`kids-float-tile ${settingsOpen ? 'active' : ''}`}
        onClick={() => setSettingsOpen(true)}
        aria-label="播放设置"
      >
        <KidsStageIcon kind="settings" size={18} />
        <span>设置</span>
      </button>
      <button
        type="button"
        className={`kids-float-tile ${isFullscreen ? 'active' : ''}`}
        onClick={toggleFullscreen}
        aria-label={isFullscreen ? '退出全屏' : '全屏播放'}
      >
        <KidsStageIcon kind={isFullscreen ? 'fullscreen-exit' : 'fullscreen'} size={18} />
        <span>{isFullscreen ? '退出' : '全屏'}</span>
      </button>
    </>
  );

  if (audioOnly) {
    const coverSrc = lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || book.coverUrl || '';
    return (
      <div ref={shellRef} className={`kids-root ncm-shell ${controlsVisible ? '' : 'controls-hidden'}`}>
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

        {toastMsg && <div className="kids-reader-toast" role="status">{toastMsg}</div>}
        <KidsStageTopBar
          className="ncm-top"
          backTo={`/courses/${book.mediaId}`}
          availableModes={availableModes}
          activeMode="audio"
          onSelectMode={handleModeSwitch}
          onInteract={pokeControls}
          right={topRightControls}
        />

        <main className="ncm-body" onClick={toggleControls}>
          <div
            className="ncm-disc-col"
            onClick={(e) => {
              e.stopPropagation();
              pokeControls();
              togglePlay();
            }}
          >
            <div className="ncm-vinyl-stage">
              <div className="ncm-vinyl-wrap">
                <svg
                  className={`ncm-arm-svg ${playing ? 'playing' : ''}`}
                  viewBox="0 0 92 136"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="ncmArmMetal" x1="68" y1="20" x2="24" y2="112" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor="#f5ece0" />
                      <stop offset="48%" stopColor="#cbb59a" />
                      <stop offset="100%" stopColor="#8c755d" />
                    </linearGradient>
                    <radialGradient id="ncmPivotGrad" cx="40%" cy="35%" r="65%">
                      <stop offset="0%" stopColor="#fffdf9" />
                      <stop offset="100%" stopColor="#dfd0bd" />
                    </radialGradient>
                  </defs>
                  <circle cx="68" cy="20" r="16" fill="rgba(120,82,44,0.12)" />
                  <circle cx="68" cy="20" r="14" fill="url(#ncmPivotGrad)" stroke="#d1bea5" strokeWidth="1.8" />
                  <path
                    d="M68 20 L54 82 L35 108"
                    stroke="rgba(80,56,30,0.22)"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(2, 3)"
                  />
                  <path
                    d="M68 20 L54 82 L35 108"
                    stroke="url(#ncmArmMetal)"
                    strokeWidth="5.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect
                    x="22"
                    y="100"
                    width="15"
                    height="22"
                    rx="4.5"
                    transform="rotate(34 29 111)"
                    fill="#2b2725"
                    stroke="#f3e6d6"
                    strokeWidth="1.6"
                  />
                  <circle cx="27" cy="114" r="2.6" fill="#e56a2c" />
                  <circle cx="68" cy="20" r="6" fill="#e56a2c" />
                  <circle cx="66.5" cy="18.5" r="2" fill="#ffd9bc" />
                </svg>
                <div className="ncm-disc-ring">
                  <div className={`ncm-disc ${playing ? 'playing' : ''}`}>
                    <div className="ncm-disc-cover-wrap">
                      {coverSrc && <img src={coverSrc} alt={lesson.title} className="ncm-disc-cover" referrerPolicy="no-referrer" />}
                      <span className="ncm-disc-hole" aria-hidden="true" />
                    </div>
                  </div>
                </div>
              </div>
              <span className="ncm-deck-hint">♪ {playing ? '磨耳朵播放中' : '轻触唱片开始播放'}</span>
            </div>
          </div>

          <div className="ncm-lyric-col">
            <div className="ncm-lyric-head">
              <div className="ncm-title-row">
                <h1 className="ncm-track-title">{String(lesson.seq).padStart(2, '0')}. {lesson.title}</h1>
                <span className="ncm-book-chip">{book.title}</span>
              </div>
            </div>
            <div ref={lyricsBoxRef} className="ncm-lyrics" aria-label="同步歌词">
              {lyricLines.length > 0 && captionMode !== 'off' ? (
                lyricLines.map((line, i) => {
                  const isAct = i === activeIdx || (activeIdx < 0 && i === 0);
                  return (
                    <button
                      key={`${line.start}-${i}`}
                      ref={i === activeIdx ? activeLineRef : undefined}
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

        <KidsMediaTransport
          curTime={curTime}
          duration={duration}
          playing={playing}
          loopOne={loopOne}
          rate={rate}
          canPrev={Boolean(prevLesson)}
          canNext={Boolean(nextLesson)}
          onSeek={(t) => {
            if (mediaRef.current) mediaRef.current.currentTime = t;
            setCurTime(t);
          }}
          onToggleLoop={toggleLoop}
          onPrev={() => prevLesson && onNavigateLesson?.(prevLesson.lessonId, { autoplay: true, radio: isSongMode, mode: navModeArg })}
          onTogglePlay={togglePlay}
          onNext={() => nextLesson && onNavigateLesson?.(nextLesson.lessonId, { autoplay: true, radio: isSongMode, mode: navModeArg })}
          onCycleRate={cycleRate}
          onInteract={pokeControls}
        />

        <KidsPlaylistDrawer
          open={playlistOpen}
          mediaId={book.mediaId}
          activeLessonId={lesson.lessonId}
          onClose={() => setPlaylistOpen(false)}
          onSelectLesson={(lid) => onNavigateLesson?.(lid, { autoplay: true, radio: isSongMode, mode: navModeArg })}
        />
      </div>
    );
  }

  return (
    <div ref={shellRef} className={`kids-root kids-sp-shell kids-vid-cinema ${controlsVisible ? '' : 'controls-hidden'}`}>
      {(lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || book.coverUrl) && (
        <div className="kids-vid-bg" aria-hidden="true">
          <img src={lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || book.coverUrl} alt="" referrerPolicy="no-referrer" />
        </div>
      )}
      {toastMsg && <div className="kids-reader-toast" role="status">{toastMsg}</div>}
      <KidsStageTopBar
        className="ncm-top"
        backTo={`/courses/${book.mediaId}`}
        availableModes={availableModes}
        activeMode="video"
        onSelectMode={handleModeSwitch}
        onInteract={pokeControls}
        right={topRightControls}
      />

      <div className="kids-vid-title-pill" aria-hidden="true">
        {String(lesson.seq).padStart(2, '0')}. {lesson.title}
      </div>

      <main className="kids-vid-stage" onClick={toggleControls}>
        <video
          ref={mediaRef}
          src={mediaSrc}
          poster={lesson.snapshot?.url || lesson.snapshot?.fallbackUrl || undefined}
          playsInline
          autoPlay={autoPlayOnLoad}
          referrerPolicy="no-referrer"
          className="kids-vid-el"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
          onEnded={handleEnded}
          onError={handleError}
        />
        {activeCue && captionMode !== 'off' && (
          <div className="kids-vid-sub-overlay" onClick={(e) => e.stopPropagation()}>
            {activeCue.en && <div style={{ fontSize: 15, fontWeight: 700 }}>{renderSrtWords(activeCue.en, onWordClick)}</div>}
            {captionMode === 'bilingual' && activeCue.cn && <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>{activeCue.cn}</div>}
          </div>
        )}
      </main>

      <KidsMediaTransport
        curTime={curTime}
        duration={duration}
        playing={playing}
        loopOne={loopOne}
        rate={rate}
        canPrev={Boolean(prevLesson)}
        canNext={Boolean(nextLesson)}
        onSeek={(t) => {
          if (mediaRef.current) mediaRef.current.currentTime = t;
          setCurTime(t);
        }}
        onToggleLoop={toggleLoop}
        onPrev={() => prevLesson && onNavigateLesson?.(prevLesson.lessonId, { autoplay: true, mode: 'video' })}
        onTogglePlay={togglePlay}
        onNext={() => nextLesson && onNavigateLesson?.(nextLesson.lessonId, { autoplay: true, mode: 'video' })}
        onCycleRate={cycleRate}
        onInteract={pokeControls}
      />

      <KidsPlaylistDrawer
        open={playlistOpen}
        mediaId={book.mediaId}
        activeLessonId={lesson.lessonId}
        onClose={() => setPlaylistOpen(false)}
        onSelectLesson={(lid) => onNavigateLesson?.(lid, { autoplay: true, mode: 'video' })}
      />

      <KidsVideoSettingsModal
        open={settingsOpen}
        rate={rate}
        loopOne={loopOne}
        sleepMins={sleepMins}
        captionMode={captionMode}
        hasCaptions={hasCaptions}
        isFullscreen={isFullscreen}
        onChangeRate={(r) => { setRate(r); showToast(`语速已调至 ${r}×`); }}
        onToggleLoop={toggleLoop}
        onChangeSleep={(m) => { setSleepMins(m); showToast(m > 0 ? `将在 ${m} 分钟后暂停` : '已取消定时关闭'); }}
        onChangeCaption={setCaptionMode}
        onToggleFullscreen={toggleFullscreen}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
