import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client';
import {
  ArrowLeftIcon,
  ClockIcon,
  CloseIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from '../Icons';
import { KidsStageIcon } from './KidsStageIcons';

const SLEEP_OPTIONS = [0, 10, 20, 30, 60];
const RATES = [0.75, 1, 1.15, 1.25];

function fmtCountdown(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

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
  const [sleepRemainSec, setSleepRemainSec] = useState(0);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [playlistItems, setPlaylistItems] = useState([]);
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [rate, setRate] = useState(1);
  const [captionMode, setCaptionMode] = useState('bilingual');
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mediaSrc, setMediaSrc] = useState('');
  const [controlsVisible, setControlsVisible] = useState(true);

  const mediaRef = useRef(null);
  const hideTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 1800);
  }, []);

  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);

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

  const openPlaylist = useCallback(() => {
    setPlaylistOpen(true);
    if (playlistItems.length > 0 || playlistLoading) return;
    setPlaylistLoading(true);
    apiFetch(`/api/courses/books/${encodeURIComponent(book.mediaId)}`)
      .then((res) => {
        const list = [];
        (res.chapters || []).forEach((ch) => (ch.lessons || []).forEach((l) => list.push(l)));
        if (!list.length && Array.isArray(res.lessons)) list.push(...res.lessons);
        setPlaylistItems(list);
      })
      .catch(() => {})
      .finally(() => setPlaylistLoading(false));
  }, [book.mediaId, playlistItems.length, playlistLoading]);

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
    const progPct = duration > 0 ? Math.min(100, Math.max(0, (curTime / duration) * 100)) : 0;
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

        {toastMsg && <div className="kids-reader-toast" role="status">{toastMsg}</div>}
        <header className="ncm-top" onClick={(e) => { e.stopPropagation(); bumpControls(); }}>
          <div className="kids-sp-bar-left">
            <Link to={`/courses/${book.mediaId}`} className="kids-float-circle" aria-label="返回课程目录">
              <ArrowLeftIcon size={22} />
            </Link>
            <div className="kids-mode-group">
              {availableModes.filter((m) => m.key !== 'video').map((m) => (
                <button key={m.key} type="button" className="kids-mode-tile" onClick={() => onSelectMode(m.key)}>
                  <KidsStageIcon kind={m.key} size={18} />
                  <span>{shortLabel[m.key] || m.label}</span>
                </button>
              ))}
              <button type="button" className="kids-mode-tile active" aria-current="page">
                <KidsStageIcon kind="audio" size={18} />
                <span>快乐听</span>
              </button>
            </div>
            {canVideo && (
              <button type="button" className="kids-float-tile" onClick={() => setAudioOnly(false)}>
                <KidsStageIcon kind="video" size={18} />
                <span>视频</span>
              </button>
            )}
          </div>
          <div className="kids-sp-bar-right">
            {lyricLines.length > 0 && (
              <button
                type="button"
                className={`kids-float-tile ${captionMode !== 'off' ? 'active' : ''}`}
                onClick={() => setCaptionMode((m) => (m === 'bilingual' ? 'en' : m === 'en' ? 'off' : 'bilingual'))}
              >
                <KidsStageIcon kind="bilingual" size={18} />
                <span>{captionMode === 'bilingual' ? '双语' : captionMode === 'en' ? '英文' : '纯享'}</span>
              </button>
            )}
            <button
              type="button"
              className={`kids-float-tile ${sleepMins > 0 ? 'active' : ''}`}
              onClick={() => {
                const next = SLEEP_OPTIONS[(SLEEP_OPTIONS.indexOf(sleepMins) + 1) % SLEEP_OPTIONS.length];
                setSleepMins(next);
                showToast(next > 0 ? `将在 ${next} 分钟后暂停` : '已取消定时关闭');
              }}
            >
              <KidsStageIcon kind="clock" size={18} />
              <span className={sleepMins > 0 ? 'ncm-sleep-val' : ''}>
                {sleepMins > 0 ? fmtCountdown(sleepRemainSec) : '定时'}
              </span>
            </button>
            <button
              type="button"
              className={`kids-float-tile ${playlistOpen ? 'active' : ''}`}
              onClick={openPlaylist}
              aria-label="播放列表"
            >
              <KidsStageIcon kind="queue" size={18} />
              <span>列表</span>
            </button>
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

        <footer className="ncm-foot" onClick={(e) => { e.stopPropagation(); bumpControls(); }}>
          <div className="ncm-prog-row">
            <span className="ncm-time">{fmtTime(curTime)}</span>
            <input
              type="range"
              className="ncm-range"
              min={0}
              max={Math.max(1, duration)}
              step={0.2}
              value={Math.min(curTime, Math.max(1, duration))}
              style={{ '--prog': `${progPct}%` }}
              onChange={(e) => {
                bumpControls();
                const t = Number(e.target.value);
                if (mediaRef.current) mediaRef.current.currentTime = t;
                setCurTime(t);
              }}
              aria-label="播放进度"
            />
            <span className="ncm-time right">{fmtTime(duration)}</span>
          </div>
          <div className="ncm-ctrl-row">
            <button
              type="button"
              className={`ncm-icon-btn ncm-loop-btn ${loopOne ? 'active' : ''}`}
              onClick={() => {
                setLoopOne((v) => {
                  const next = !v;
                  setAutoNext(!next);
                  showToast(next ? '已切换为：单曲循环' : '已切换为：列表循环');
                  return next;
                });
              }}
              aria-label={loopOne ? '单曲循环' : '列表循环'}
              title={loopOne ? '单曲循环' : '列表循环'}
            >
              <RepeatIcon size={18} />
              {loopOne && <span className="ncm-loop-one-dot" aria-hidden="true">1</span>}
            </button>
            <button
              type="button"
              className="ncm-icon-btn"
              disabled={!prevLesson}
              onClick={() => prevLesson && onNavigateLesson?.(prevLesson.lessonId, { autoplay: true, radio: isSongMode })}
              aria-label="上一集"
            >
              <SkipBackIcon size={19} />
            </button>
            <button type="button" className="ncm-play-btn" onClick={togglePlay} aria-label={playing ? '暂停' : '播放'}>
              {playing ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
            </button>
            <button
              type="button"
              className="ncm-icon-btn"
              disabled={!nextLesson}
              onClick={() => nextLesson && onNavigateLesson?.(nextLesson.lessonId, { autoplay: true, radio: isSongMode })}
              aria-label="下一集"
            >
              <SkipForwardIcon size={19} />
            </button>
            <button
              type="button"
              className={`ncm-icon-btn ncm-rate-btn ${rate !== 1 ? 'active' : ''}`}
              onClick={() => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length])}
              aria-label="切换语速"
            >
              {rate}×
            </button>
          </div>
        </footer>

        {playlistOpen && (
          <div className="kids-modal-mask" onClick={() => setPlaylistOpen(false)}>
            <aside className="ncm-playlist-drawer" onClick={(e) => e.stopPropagation()} aria-label="节目播放列表">
              <div className="ncm-playlist-head">
                <strong>节目列表 ({playlistItems.length || '…'})</strong>
                <button type="button" className="kids-modal-close" style={{ position: 'static' }} onClick={() => setPlaylistOpen(false)} aria-label="关闭列表">
                  <CloseIcon size={18} />
                </button>
              </div>
              <div className="ncm-playlist-list">
                {playlistLoading ? (
                  <div className="kids-loading-inline" style={{ minHeight: 120 }}>
                    <span className="lr-spinner" aria-hidden="true" />
                    <span>加载节目单…</span>
                  </div>
                ) : playlistItems.length === 0 ? (
                  <div style={{ padding: 16, textAlign: 'center', color: 'var(--kids-muted)', fontSize: 13 }}>暂无更多节目</div>
                ) : (
                  playlistItems.map((it) => {
                    const isCur = String(it.lessonId) === String(lesson.lessonId);
                    return (
                      <button
                        key={it.lessonId}
                        type="button"
                        className={`ncm-playlist-item ${isCur ? 'active' : ''}`}
                        onClick={() => {
                          setPlaylistOpen(false);
                          if (!isCur) {
                            onNavigateLesson?.(it.lessonId, { autoplay: true, radio: isSongMode });
                          }
                        }}
                      >
                        <span className="ncm-playlist-seq">{String(it.seq || 0).padStart(2, '0')}</span>
                        <span className="ncm-playlist-title">{it.title}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          </div>
        )}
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
