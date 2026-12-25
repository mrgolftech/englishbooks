import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
} from '../Icons';

const RATES = [0.75, 1, 1.15, 1.25];
const CAPTION_MODES = [
  { key: 'bilingual', label: '双语' },
  { key: 'en', label: '仅英文' },
  { key: 'off', label: '隐藏字幕' },
];

function renderClickableText(text, onWordClick) {
  if (!text) return null;
  return text.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g).map((part, idx) => {
    if (/^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(part)) {
      return (
        <button
          key={idx}
          type="button"
          className="cl-word-btn"
          onClick={() => onWordClick(part.replace(/^['’]+|['’]+$/g, ''), text)}
        >
          {part}
        </button>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function CourseReaderStage({
  lesson,
  initialPage = 0,
  onWordClick,
  onProgress,
}) {
  const pages = lesson.pages || [];
  const [pageIdx, setPageIdx] = useState(() =>
    Math.min(Math.max(0, initialPage), Math.max(0, pages.length - 1))
  );
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [autoTurn, setAutoTurn] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const [captionMode, setCaptionMode] = useState('bilingual');
  const [activePr, setActivePr] = useState(null);
  const [audioSrc, setAudioSrc] = useState(lesson.audio?.url || lesson.audio?.fallbackUrl || '');
  const audioRef = useRef(null);
  const segEndRef = useRef(null);

  useEffect(() => {
    setPageIdx(Math.min(Math.max(0, initialPage), Math.max(0, pages.length - 1)));
    setActivePr(null);
    setPlaying(false);
    setAudioSrc(lesson.audio?.url || lesson.audio?.fallbackUrl || '');
  }, [lesson.lessonId, initialPage, pages.length, lesson.audio]);

  const current = pages[pageIdx] || null;
  const hasAudio = Boolean(audioSrc);

  const playSegment = useCallback(
    async (startSec, endSec, pr = null) => {
      const el = audioRef.current;
      if (!el || !hasAudio) return;
      segEndRef.current = typeof endSec === 'number' && endSec > 0 ? endSec : null;
      setActivePr(pr);
      try {
        if (typeof startSec === 'number' && startSec >= 0) {
          el.currentTime = startSec;
        }
        el.playbackRate = rate;
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    },
    [hasAudio, rate]
  );

  const goToPage = useCallback(
    (nextIdx, autoPlay = false) => {
      const clamped = Math.min(Math.max(0, nextIdx), Math.max(0, pages.length - 1));
      setPageIdx(clamped);
      setActivePr(null);
      const target = pages[clamped];
      onProgress?.({
        lastMode: 'read',
        lastPage: clamped,
        completed: clamped >= pages.length - 1,
      });
      if (autoPlay && target && typeof target.start === 'number') {
        playSegment(target.start, target.end, null);
      }
    },
    [pages, onProgress, playSegment]
  );

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = rate;
  }, [rate]);

  const handleTimeUpdate = () => {
    const el = audioRef.current;
    if (!el || !playing) return;
    const t = el.currentTime;
    if (segEndRef.current !== null && t >= segEndRef.current) {
      if (activePr || !autoTurn || pageIdx >= pages.length - 1) {
        el.pause();
        setPlaying(false);
        if (!activePr && pageIdx >= pages.length - 1) {
          onProgress?.({ lastMode: 'read', lastPage: pageIdx, completed: true });
        }
      } else {
        goToPage(pageIdx + 1, true);
      }
    }
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !hasAudio) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else if (current && typeof current.start === 'number') {
      playSegment(current.start, current.end, null);
    } else {
      segEndRef.current = null;
      el.playbackRate = rate;
      el.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowLeft') goToPage(pageIdx - 1, false);
      else if (e.key === 'ArrowRight') goToPage(pageIdx + 1, false);
      else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!current) {
    return <div className="cl-stage-card">本课暂无绘本页图</div>;
  }

  const displayEn = activePr?.en || current.en;
  const displayCn = activePr?.cn || current.cn;
  const hasHotspots = (current.pointReads || []).length > 0;

  return (
    <div className="cl-stage-card">
      {hasAudio && (
        <audio
          ref={audioRef}
          src={audioSrc}
          preload="metadata"
          referrerPolicy="no-referrer"
          onTimeUpdate={handleTimeUpdate}
          onEnded={() => setPlaying(false)}
          onError={() => {
            if (lesson.audio?.fallbackUrl && audioSrc !== lesson.audio.fallbackUrl) {
              setAudioSrc(lesson.audio.fallbackUrl);
            }
          }}
        />
      )}

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <div className="cl-page-canvas">
          <img
            src={current.imageUrl || current.imageFallbackUrl}
            alt={`第 ${current.page} 页`}
            className="cl-page-img"
            referrerPolicy="no-referrer"
            onError={(e) => {
              if (current.imageFallbackUrl && e.currentTarget.src !== current.imageFallbackUrl) {
                e.currentTarget.src = current.imageFallbackUrl;
              }
            }}
          />
          {hasHotspots &&
            current.pointReads.map((pr, idx) => {
              const r = pr.rect;
              if (!r) return null;
              const isAct = activePr && activePr.index === pr.index;
              return (
                <button
                  key={`${pr.index}-${idx}`}
                  type="button"
                  title={pr.en || '点读句子'}
                  className={`cl-hotspot ${showHotspots ? 'visible' : ''} ${isAct ? 'active' : ''}`}
                  style={{
                    left: `${Number(r.x) * 100}%`,
                    top: `${Number(r.y) * 100}%`,
                    width: `${Number(r.width) * 100}%`,
                    height: `${Number(r.height) * 100}%`,
                  }}
                  onClick={() => playSegment(pr.start, pr.end, pr)}
                />
              );
            })}
        </div>
      </div>

      {captionMode !== 'off' && (displayEn || displayCn) && (
        <div className="cl-caption-box">
          {displayEn && <div className="cl-en-line">{renderClickableText(displayEn, onWordClick)}</div>}
          {captionMode === 'bilingual' && displayCn && <div className="cl-cn-line">{displayCn}</div>}
        </div>
      )}

      <div className="cl-controls">
        <div className="course-filter-bar">
          <button type="button" className="btn-secondary btn-sm" disabled={pageIdx <= 0} onClick={() => goToPage(pageIdx - 1, false)}>
            <ArrowLeftIcon size={16} /> 上一页
          </button>
          <span style={{ fontSize: 13, fontWeight: 700 }}>{pageIdx + 1} / {pages.length}</span>
          <button type="button" className="btn-secondary btn-sm" disabled={pageIdx >= pages.length - 1} onClick={() => goToPage(pageIdx + 1, false)}>
            下一页 <ArrowRightIcon size={16} />
          </button>
        </div>

        <div className="course-filter-bar">
          {hasAudio && (
            <>
              <button type="button" className="btn-primary btn-sm" onClick={togglePlay}>
                {playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
                <span>{playing ? '暂停' : '朗读本页'}</span>
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => playSegment(current.start, current.end, null)}
                title="重读本页"
              >
                <ReplayIcon size={15} />
              </button>
              <button
                type="button"
                className={`course-tab-btn ${autoTurn ? 'active' : ''}`}
                onClick={() => setAutoTurn((v) => !v)}
              >
                自动翻页
              </button>
              <button
                type="button"
                className="course-tab-btn"
                onClick={() => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length])}
              >
                {rate}×
              </button>
            </>
          )}
          {hasHotspots && (
            <button
              type="button"
              className={`course-tab-btn ${showHotspots ? 'active' : ''}`}
              onClick={() => setShowHotspots((v) => !v)}
            >
              点读框
            </button>
          )}
          <button
            type="button"
            className="course-tab-btn"
            onClick={() =>
              setCaptionMode((m) => CAPTION_MODES[(CAPTION_MODES.findIndex((c) => c.key === m) + 1) % CAPTION_MODES.length].key)
            }
          >
            {CAPTION_MODES.find((c) => c.key === captionMode)?.label}
          </button>
        </div>
      </div>
    </div>
  );
}
