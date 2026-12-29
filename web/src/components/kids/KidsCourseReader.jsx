import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSwipeNav } from '../../hooks/useSwipeNav';
import { optimizeCdnImg } from '../../lib/cdnImg';
import { loadKidsReaderPrefs, saveKidsReaderPrefs } from '../../lib/kidsReaderPrefs';
import { registerNativeBackHandler, setNativeOrientation } from '../../lib/native';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CloseIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
} from '../Icons';
import KidsReaderSettingsModal from './KidsReaderSettingsModal';
import KidsRecorderBar from './KidsRecorderBar';
import { KidsStageIcon } from './KidsStageIcons';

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

export default function KidsCourseReader({
  book,
  lesson,
  initialPage = 0,
  availableModes = [],
  activeMode = 'read',
  onSelectMode,
  prevLesson,
  nextLesson,
  onNavigateLesson,
  onWordClick,
  onProgress,
}) {
  const { preferences, updatePreferences } = useAuth();
  const pages = lesson.pages || [];
  const [pageIdx, setPageIdx] = useState(() =>
    Math.min(Math.max(0, initialPage), Math.max(0, pages.length - 1))
  );
  const [readerPrefs, setReaderPrefs] = useState(() =>
    loadKidsReaderPrefs(preferences.playbackRate || 1.0, preferences.captionMode !== 'en')
  );
  const [playing, setPlaying] = useState(false);
  const [showHotspots, setShowHotspots] = useState(false);
  const [hintOpen, setHintOpen] = useState(() => loadKidsReaderPrefs().readMode === 'sentence');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [recOpen, setRecOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [toastMsg, setToastMsg] = useState('');
  const [imgAr, setImgAr] = useState(1.5);
  const [portraitMode, setPortraitMode] = useState(false);
  const [activePr, setActivePr] = useState(null);
  const [audioSrc, setAudioSrc] = useState(lesson.audio?.url || lesson.audio?.fallbackUrl || '');
  const audioRef = useRef(null);
  const segEndRef = useRef(null);
  const hideTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2000);
  }, []);

  const scheduleHideControls = useCallback(() => {
    clearTimeout(hideTimerRef.current);
    if (!playing || settingsOpen || tocOpen || recOpen) return;
    hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3800);
  }, [playing, settingsOpen, tocOpen, recOpen]);

  const pokeControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    if (playing && controlsVisible && !settingsOpen && !tocOpen && !recOpen) {
      scheduleHideControls();
    } else {
      clearTimeout(hideTimerRef.current);
    }
    return () => clearTimeout(hideTimerRef.current);
  }, [playing, controlsVisible, settingsOpen, tocOpen, recOpen, scheduleHideControls]);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  useEffect(() => () => {
    setNativeOrientation('landscape');
  }, []);

  const isPortraitBook = imgAr > 0 && imgAr < 0.92;
  const toggleOrientation = useCallback(() => {
    setPortraitMode((prev) => {
      const next = !prev;
      setNativeOrientation(next ? 'portrait' : 'landscape');
      showToast(next ? '已切换竖屏阅读，退出自动恢复横屏' : '已恢复横屏阅读');
      return next;
    });
  }, [showToast]);

  useEffect(() => {
    setPageIdx(Math.min(Math.max(0, initialPage), Math.max(0, pages.length - 1)));
    setActivePr(null);
    setPlaying(false);
    setAudioSrc(lesson.audio?.url || lesson.audio?.fallbackUrl || '');
  }, [lesson.lessonId, initialPage, pages.length, lesson.audio]);

  useEffect(() => {
    if (!tocOpen) return undefined;
    return registerNativeBackHandler(() => {
      setTocOpen(false);
      return true;
    });
  }, [tocOpen]);

  useEffect(() => {
    if (!hintOpen) return undefined;
    return registerNativeBackHandler(() => {
      setHintOpen(false);
      return true;
    });
  }, [hintOpen]);

  useEffect(() => {
    [pageIdx + 1, pageIdx + 2, pageIdx - 1].forEach((idx) => {
      const p = pages[idx];
      if (!p) return;
      const src = optimizeCdnImg(p.imageUrl || p.imageFallbackUrl, 1280, 84);
      if (src) {
        const img = new Image();
        img.referrerPolicy = 'no-referrer';
        img.src = src;
      }
    });
  }, [pageIdx, pages]);

  const current = pages[pageIdx] || null;
  const currentRawImg = current?.imageUrl || current?.imageFallbackUrl || '';
  const currentOptImg = optimizeCdnImg(currentRawImg, 1280, 84);
  const hasAudio = Boolean(audioSrc);
  const autoTurn = readerPrefs.readMode === 'sentence';

  const playSegment = useCallback(
    async (startSec, endSec, pr = null) => {
      const el = audioRef.current;
      if (!el || !hasAudio) return;
      segEndRef.current = typeof endSec === 'number' && endSec > 0 ? endSec : null;
      setActivePr(pr);
      try {
        if (typeof startSec === 'number' && startSec >= 0) el.currentTime = startSec;
        el.playbackRate = readerPrefs.rate;
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    },
    [hasAudio, readerPrefs.rate]
  );

  const goToPage = useCallback(
    (nextIdx, autoPlay = false) => {
      const clamped = Math.min(Math.max(0, nextIdx), Math.max(0, pages.length - 1));
      setPageIdx(clamped);
      setActivePr(null);
      const target = pages[clamped];
      onProgress?.({ lastMode: 'read', lastPage: clamped, completed: clamped >= pages.length - 1 });
      if (autoPlay && target && typeof target.start === 'number') {
        playSegment(target.start, target.end, null);
      }
    },
    [pages, onProgress, playSegment]
  );

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = readerPrefs.rate;
  }, [readerPrefs.rate]);

  const handleTimeUpdate = () => {
    const el = audioRef.current;
    if (!el || !playing) return;
    if (segEndRef.current !== null && el.currentTime >= segEndRef.current) {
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
      el.playbackRate = readerPrefs.rate;
      el.play().then(() => setPlaying(true)).catch(() => {});
    }
  };

  const handleApplySettings = (next) => {
    const prev = readerPrefs;
    setReaderPrefs(next);
    saveKidsReaderPrefs(next);
    if (audioRef.current) audioRef.current.playbackRate = next.rate;
    if (next.readMode === 'point') {
      setShowHotspots(true);
      setRecOpen(false);
    } else if (next.readMode === 'follow') {
      setRecOpen(true);
    } else if (next.readMode === 'sentence') {
      setRecOpen(false);
      setHintOpen(true);
    }
    if (next.fontSize !== prev.fontSize || next.showZh !== prev.showZh) {
      setHintOpen(true);
    }
    const modeNames = { point: '课文点读', follow: '绘本跟读', sentence: '逐句连读' };
    const fontNames = { sm: '小字', md: '中字', lg: '大字' };
    showToast(`${modeNames[next.readMode] || '已保存'} · ${next.rate}x · ${fontNames[next.fontSize] || '中字'} · 中文${next.showZh ? '开' : '关'}`);
    updatePreferences({
      playbackRate: next.rate,
      captionMode: next.showZh ? 'bilingual' : 'en',
      autoTurnPage: next.readMode === 'sentence',
    }).catch(() => {});
  };

  const swipeHandlers = useSwipeNav({
    onPrev: () => { if (pageIdx > 0) goToPage(pageIdx - 1, false); },
    onNext: () => { if (pageIdx < pages.length - 1) goToPage(pageIdx + 1, false); },
  });

  if (!current) return null;
  const displayEn = activePr?.en || current.en || lesson.title;
  const displayCn = activePr?.cn || current.cn || '';
  const hasHotspots = (current.pointReads || []).length > 0;

  return (
    <div
      className={`kids-root kids-reader-shell ${controlsVisible ? '' : 'controls-hidden'} ${hintOpen ? 'hint-open' : ''}`}
      data-page-count={pages.length}
      data-has-point-reads={hasHotspots ? '1' : '0'}
      {...swipeHandlers}
    >
      {toastMsg && <div className="kids-reader-toast" role="status">{toastMsg}</div>}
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

      <div
        className="kids-reader-stage"
        onClick={() => setControlsVisible((v) => !v)}
      >
        <button type="button" className="kids-flip-zone prev" disabled={pageIdx <= 0} onClick={(e) => { e.stopPropagation(); goToPage(pageIdx - 1, false); }} aria-label="上一页">
          <ArrowLeftIcon size={28} />
        </button>
        <div className="kids-reader-img-box" style={{ '--img-ar': imgAr }}>
          <img
            src={currentOptImg}
            alt={`第 ${current.page} 页`}
            className="kids-reader-img"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              if (w > 0 && h > 0) setImgAr(w / h);
            }}
            onError={(e) => {
              const cur = e.currentTarget.src;
              if (currentRawImg && cur !== currentRawImg) {
                e.currentTarget.src = currentRawImg;
              } else if (current.imageFallbackUrl && cur !== current.imageFallbackUrl) {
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
                  style={{ left: `${Number(r.x) * 100}%`, top: `${Number(r.y) * 100}%`, width: `${Number(r.width) * 100}%`, height: `${Number(r.height) * 100}%` }}
                  onClick={(e) => { e.stopPropagation(); playSegment(pr.start, pr.end, pr); }}
                />
              );
            })}
        </div>
        <button type="button" className="kids-flip-zone next" disabled={pageIdx >= pages.length - 1} onClick={(e) => { e.stopPropagation(); goToPage(pageIdx + 1, false); }} aria-label="下一页">
          <ArrowRightIcon size={28} />
        </button>
      </div>

      <div className="kids-corner-tl" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        <Link to={`/courses/${book.mediaId}`} className="kids-float-circle" aria-label="返回课程目录">
          <ArrowLeftIcon size={22} />
        </Link>
        <div className="kids-mode-group">
          {availableModes.map((m) => (
            <button
              key={m.key}
              type="button"
              className={`kids-mode-tile ${activeMode === m.key && !recOpen ? 'active' : ''}`}
              onClick={() => {
                setRecOpen(false);
                if (m.key !== 'read' && portraitMode) {
                  setPortraitMode(false);
                  setNativeOrientation('landscape');
                }
                onSelectMode(m.key);
              }}
            >
              <KidsStageIcon kind={m.iconKind || m.key} size={18} />
              <span>{m.label}</span>
            </button>
          ))}
          <button
            type="button"
            className={`kids-mode-tile ${recOpen ? 'active' : ''}`}
            onClick={() => setRecOpen((v) => !v)}
          >
            <KidsStageIcon kind="mic" size={18} />
            <span>录音</span>
          </button>
        </div>
      </div>

      <div className="kids-corner-tr" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        {hasAudio && (
          <button type="button" className="kids-float-tile primary" onClick={togglePlay} aria-label={playing ? '暂停朗读' : '朗读本页'}>
            {playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            <span>听</span>
          </button>
        )}
        {hasHotspots && (
          <button
            type="button"
            className={`kids-float-tile ${showHotspots ? 'active' : ''}`}
            onClick={() => setShowHotspots((v) => !v)}
            aria-label="切换点读框"
          >
            <KidsStageIcon kind="tap" size={18} />
            <span>{showHotspots ? '隐框' : '热区'}</span>
          </button>
        )}
        {(isPortraitBook || portraitMode) && (
          <button
            type="button"
            className={`kids-float-tile ${portraitMode ? 'active' : ''}`}
            onClick={toggleOrientation}
            aria-label={portraitMode ? '切换为横屏' : '切换为竖屏'}
          >
            <KidsStageIcon kind="rotate" size={18} />
            <span>{portraitMode ? '横屏' : '竖屏'}</span>
          </button>
        )}
        <button type="button" className="kids-float-tile" onClick={() => setSettingsOpen(true)} aria-label="点读设置">
          <KidsStageIcon kind="settings" size={18} />
          <span>设置</span>
        </button>
      </div>

      <div className="kids-corner-bl" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        <button type="button" className="kids-float-circle" onClick={() => setTocOpen(true)} aria-label="页面目录">
          <KidsStageIcon kind="toc" size={16} />
          <span>目录</span>
        </button>
        {hasAudio && (
          <button
            type="button"
            className="kids-float-circle"
            onClick={() => playSegment(current.start, current.end, null)}
            aria-label="复读本页"
          >
            <ReplayIcon size={15} />
            <span>本页</span>
          </button>
        )}
      </div>

      <button
        type="button"
        className="kids-page-indicator"
        onClick={(e) => { e.stopPropagation(); pokeControls(); }}
        aria-label="页码与呼出控制栏"
      >
        {`${pageIdx + 1}/${pages.length}`}
      </button>

      {!hintOpen ? (
        <div className="kids-corner-br" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="kids-hint-toggle" onClick={() => setHintOpen(true)}>
            <span>提示</span>
            <span>▲</span>
          </button>
        </div>
      ) : (
        <section className="kids-hint-drawer" aria-label="台词提示" onClick={(e) => e.stopPropagation()}>
          <div className="kids-hint-text-col">
            <div className={`kids-hint-en size-${readerPrefs.fontSize}`}>
              {renderClickableText(displayEn, onWordClick)}
            </div>
            {readerPrefs.showZh && displayCn && (
              <div className="kids-hint-zh">{displayCn}</div>
            )}
          </div>
          <div className="kids-hint-actions">
            <button
              type="button"
              className="kids-hint-collapse-btn"
              onClick={() => setHintOpen(false)}
              aria-label="收起提示"
            >
              ▼
            </button>
          </div>
        </section>
      )}

      {tocOpen && (
        <div className="kids-modal-mask" onClick={() => setTocOpen(false)}>
          <aside className="kids-toc-drawer" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15 }}>{lesson.title}</strong>
              <button type="button" className="kids-modal-close" style={{ position: 'static' }} onClick={() => setTocOpen(false)} aria-label="关闭目录">
                <CloseIcon size={18} />
              </button>
            </div>
            <div className="kids-toc-grid">
              {pages.map((p, idx) => (
                <button
                  key={p.page}
                  type="button"
                  className={`kids-toc-item ${idx === pageIdx ? 'active' : ''}`}
                  onClick={() => { goToPage(idx, false); setTocOpen(false); }}
                >
                  第 {idx + 1} 页
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="kids-btn-cancel" style={{ flex: 1, minHeight: 38, fontSize: 13 }} disabled={!prevLesson} onClick={() => { setTocOpen(false); onNavigateLesson(prevLesson.lessonId); }}>
                上一课
              </button>
              <button type="button" className="kids-btn-confirm" style={{ flex: 1, minHeight: 38, fontSize: 13 }} disabled={!nextLesson} onClick={() => { setTocOpen(false); onNavigateLesson(nextLesson.lessonId); }}>
                下一课
              </button>
            </div>
          </aside>
        </div>
      )}

      <KidsRecorderBar
        open={recOpen}
        onClose={() => setRecOpen(false)}
        pageKey={`${lesson.lessonId}-${pageIdx}`}
        onPlayReference={hasAudio ? () => playSegment(current.start, current.end, null) : undefined}
      />

      <KidsReaderSettingsModal
        open={settingsOpen}
        initialValues={readerPrefs}
        onClose={() => setSettingsOpen(false)}
        onConfirm={handleApplySettings}
      />
    </div>
  );
}
