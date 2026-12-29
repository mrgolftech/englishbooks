import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, mediaUrl } from '../../api/client';
import { useStageControls } from '../../hooks/useStageControls';
import { buildIntensiveListenLines } from '../../lib/intensiveListen';
import KidsMediaTransport, { RATES } from './KidsMediaTransport';
import KidsPlaylistDrawer from './KidsPlaylistDrawer';
import { KidsStageIcon } from './KidsStageIcons';
import KidsStageTopBar from './KidsStageTopBar';
import KidsVinylDisc from './KidsVinylDisc';

const SLEEP_OPTIONS = [0, 10, 20, 30, 60];

function fmtCountdown(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function renderClickableLine(text, pageNo, contextPatches, onWordClick) {
  if (!text) return null;
  const pagePatch = contextPatches?.[String(pageNo)] || {};
  const tokens = text.match(/[A-Za-z]+(?:['’][A-Za-z]+)?[^A-Za-z\s]*|\s+|[^A-Za-z\s]+/g) || [];
  return tokens.map((token, idx) => {
    const m = token.match(/^([A-Za-z]+(?:['’][A-Za-z]+)?)(.*)$/);
    if (m) {
      const word = m[1];
      const trail = m[2];
      const clean = word.replace(/^['’]+|['’]+$/g, '');
      const patch = pagePatch[clean.toLowerCase()];
      const btn = (
        <button
          type="button"
          className="cl-word-btn"
          onClick={(e) => {
            e.stopPropagation();
            onWordClick?.({ word: clean, pageNo: pageNo || 0, contextSentence: text, patch });
          }}
        >
          {word}
        </button>
      );
      return trail ? (
        <span key={idx} style={{ whiteSpace: 'nowrap' }}>{btn}{trail}</span>
      ) : (
        <span key={idx}>{btn}</span>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

export default function KidsIntensiveListenStage({
  book,
  pages = [],
  animCaptions = [],
  contextPatches,
  backTarget,
  track,
  canToggleTrack,
  autoPlayOnLoad = false,
  onSelectTrack,
  onExitListen,
  onOpenStudy,
  onOpenAnim,
  onNavigateBook,
  onWordClick,
  onActivePageChange,
  onRateChange,
  overlayOpen = false,
  pauseTick = 0,
  initialRate = 1,
}) {
  const [loopOne, setLoopOne] = useState(false);
  const [sleepMins, setSleepMins] = useState(0);
  const [sleepRemainSec, setSleepRemainSec] = useState(0);
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [seriesItems, setSeriesItems] = useState([]);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [rate, setRate] = useState(() => (RATES.includes(initialRate) ? initialRate : 1));
  const [captionMode, setCaptionMode] = useState('bilingual');
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);

  const audioRef = useRef(null);
  const lyricsBoxRef = useRef(null);
  const activeLineRef = useRef(null);
  const { controlsVisible, pokeControls, toggleControls, toastMsg, showToast } = useStageControls({
    autoHide: playing && !playlistOpen && !overlayOpen,
    delayMs: 3800,
  });

  const audioSrc = useMemo(
    () => mediaUrl(track === 'anim' ? book.animAudioPath : book.dubAudioPath),
    [track, book.animAudioPath, book.dubAudioPath]
  );
  const coverSrc = useMemo(() => mediaUrl(book.coverPath || book.printedCoverPath), [book.coverPath, book.printedCoverPath]);
  const lyricLines = useMemo(
    () => buildIntensiveListenLines(pages, animCaptions, track),
    [pages, animCaptions, track]
  );

  // Reset playback state ONLY when the audio source changes (never on rate change!)
  useEffect(() => {
    setCurTime(0);
    setDuration(0);
    setPlaying(false);
  }, [audioSrc]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [audioSrc, rate]);

  useEffect(() => {
    if (pauseTick > 0 && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setPlaying(false);
    }
  }, [pauseTick]);

  useEffect(() => {
    if (!playlistOpen || seriesItems.length > 0 || !book.seriesSlug) return;
    let active = true;
    setSeriesLoading(true);
    apiFetch(`/api/books?series=${encodeURIComponent(book.seriesSlug)}&limit=100`)
      .then((res) => {
        if (active) setSeriesItems(res.items || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSeriesLoading(false);
      });
    return () => { active = false; };
  }, [playlistOpen, seriesItems.length, book.seriesSlug]);

  useEffect(() => {
    setSeriesItems([]);
  }, [book.seriesSlug]);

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
          audioRef.current?.pause();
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

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    if (el.paused) {
      el.playbackRate = rate;
      el.play().then(() => setPlaying(true)).catch(() => {
        setPlaying(false);
        showToast('轻触唱片开始播放');
      });
    } else {
      el.pause();
      setPlaying(false);
    }
  }, [audioSrc, rate, showToast]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay]);

  const toggleLoop = useCallback(() => {
    setLoopOne((v) => {
      const next = !v;
      showToast(next ? '已切换为单曲循环' : '已切换为列表循环');
      return next;
    });
  }, [showToast]);

  const cycleSleep = useCallback(() => {
    const next = SLEEP_OPTIONS[(SLEEP_OPTIONS.indexOf(sleepMins) + 1) % SLEEP_OPTIONS.length];
    setSleepMins(next);
    showToast(next > 0 ? `${next} 分钟后自动暂停` : '已关闭定时');
  }, [sleepMins, showToast]);

  const cycleRate = useCallback(() => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
    onRateChange?.(next);
    showToast(`倍速 ${next}×`);
  }, [rate, onRateChange, showToast]);

  const cycleCaption = useCallback(() => {
    setCaptionMode((m) => {
      const next = m === 'bilingual' ? 'en' : m === 'en' ? 'off' : 'bilingual';
      showToast(next === 'bilingual' ? '双语字幕' : next === 'en' ? '仅看英文' : '纯享熏听');
      return next;
    });
  }, [showToast]);

  const activeIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < lyricLines.length; i += 1) {
      const s = lyricLines[i].start;
      if (typeof s === 'number' && curTime >= s - 0.15) idx = i;
      else if (typeof s === 'number') break;
    }
    return idx;
  }, [lyricLines, curTime]);

  useEffect(() => {
    const box = lyricsBoxRef.current;
    const line = activeLineRef.current;
    if (box && line) {
      const targetTop = line.offsetTop - box.clientHeight / 2 + line.clientHeight / 2;
      box.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [activeIdx]);

  useEffect(() => {
    const target = lyricLines[activeIdx >= 0 ? activeIdx : 0];
    if (target?.pageNo) onActivePageChange?.(target.pageNo);
  }, [activeIdx, lyricLines, onActivePageChange]);

  const handleEnded = useCallback(() => {
    setPlaying(false);
    if (loopOne) {
      const el = audioRef.current;
      if (el) {
        el.currentTime = 0;
        el.play().then(() => setPlaying(true)).catch(() => {});
      }
      return;
    }
    if (book.nextBook?.id) {
      onNavigateBook?.(book.nextBook.id, { autoplay: true, track });
    }
  }, [loopOne, book.nextBook, onNavigateBook, track]);

  const availableModes = useMemo(() => {
    const modes = [
      { key: 'read', label: '阅读', iconKind: 'read' },
      { key: 'audio', label: '快乐听', iconKind: 'audio' },
    ];
    if (book.linkedCourse?.hasVideo) modes.push({ key: 'video', label: '动画', iconKind: 'video' });
    return modes;
  }, [book.linkedCourse]);

  const handleModeSwitch = useCallback((mode) => {
    if (mode === 'audio') return;
    if (mode === 'video' && book.linkedCourse) {
      onOpenAnim?.();
      return;
    }
    onExitListen?.();
  }, [book.linkedCourse, onOpenAnim, onExitListen]);

  return (
    <div className={`kids-root ncm-shell ${controlsVisible ? '' : 'controls-hidden'}`}>
      <div className="ncm-bg" aria-hidden="true">
        {coverSrc && <img src={coverSrc} alt="" />}
      </div>
      <audio
        ref={audioRef}
        src={audioSrc}
        autoPlay={autoPlayOnLoad}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
        onEnded={handleEnded}
      />

      {toastMsg && <div className="kids-reader-toast" role="status">{toastMsg}</div>}
      <KidsStageTopBar
        className="ncm-top"
        backTo={backTarget}
        backLabel="返回书架"
        availableModes={availableModes}
        activeMode="audio"
        onSelectMode={handleModeSwitch}
        onInteract={pokeControls}
        right={(
          <>
            {canToggleTrack && (
              <button
                type="button"
                className="kids-float-tile active"
                onClick={() => onSelectTrack?.(track === 'anim' ? 'dub' : 'anim')}
                aria-label="切换音轨"
              >
                <KidsStageIcon kind={track === 'anim' ? 'video' : 'mic'} size={18} />
                <span>{track === 'anim' ? '原声' : '旁白'}</span>
              </button>
            )}
            <button
              type="button"
              className={`kids-float-tile ${captionMode !== 'off' ? 'active' : ''}`}
              onClick={cycleCaption}
            >
              <KidsStageIcon kind="bilingual" size={18} />
              <span>{captionMode === 'bilingual' ? '双语' : captionMode === 'en' ? '英文' : '纯享'}</span>
            </button>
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
              className="kids-float-tile"
              onClick={onOpenStudy}
              aria-label="绘本精讲"
            >
              <KidsStageIcon kind="study" size={18} />
              <span>精讲</span>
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
        )}
      />

      <main className="ncm-body" onClick={toggleControls}>
        <KidsVinylDisc
          coverSrc={coverSrc}
          alt={book.title}
          playing={playing}
          onClick={(e) => {
            e.stopPropagation();
            pokeControls();
            togglePlay();
          }}
        />
        <div className="ncm-lyric-col">
          <div className="ncm-lyric-head">
            <div className="ncm-title-row">
              <h1 className="ncm-track-title">#{book.number} {book.title}</h1>
              <span className="ncm-book-chip">{book.seriesTitle}</span>
            </div>
          </div>
          <div ref={lyricsBoxRef} className="ncm-lyrics" aria-label="同步歌词">
            {lyricLines.length > 0 && captionMode !== 'off' ? (
              lyricLines.map((line, i) => {
                const isAct = i === activeIdx || (activeIdx < 0 && i === 0);
                const seekToLine = (e) => {
                  e.stopPropagation();
                  if (audioRef.current && typeof line.start === 'number') {
                    audioRef.current.currentTime = line.start;
                    setCurTime(line.start);
                    if (audioRef.current.paused) togglePlay();
                  }
                };
                return (
                  <div
                    key={`${line.start ?? 'x'}-${i}`}
                    ref={i === activeIdx ? activeLineRef : undefined}
                    role="button"
                    tabIndex={0}
                    className={`ncm-line ${isAct ? 'active' : ''}`}
                    onClick={seekToLine}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        seekToLine(e);
                      }
                    }}
                  >
                    <span className="ncm-line-en">
                      {renderClickableLine(line.en, line.pageNo, contextPatches, onWordClick)}
                    </span>
                    {captionMode === 'bilingual' && line.cn && (
                      <span className="ncm-line-cn">{line.cn}</span>
                    )}
                  </div>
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
        canPrev={Boolean(book.prevBook)}
        canNext={Boolean(book.nextBook)}
        onSeek={(t) => {
          if (audioRef.current) audioRef.current.currentTime = t;
          setCurTime(t);
        }}
        onToggleLoop={toggleLoop}
        onPrev={() => book.prevBook?.id && onNavigateBook?.(book.prevBook.id, { autoplay: true, track })}
        onTogglePlay={togglePlay}
        onNext={() => book.nextBook?.id && onNavigateBook?.(book.nextBook.id, { autoplay: true, track })}
        onCycleRate={cycleRate}
        onInteract={pokeControls}
      />

      <KidsPlaylistDrawer
        open={playlistOpen}
        customItems={seriesItems}
        customLoading={seriesLoading}
        customTitle={book.seriesTitle || '系列剧集'}
        activeLessonId={book.id}
        onClose={() => setPlaylistOpen(false)}
        onSelectCustom={(bid) => onNavigateBook?.(bid, { autoplay: true, track })}
      />
    </div>
  );
}
