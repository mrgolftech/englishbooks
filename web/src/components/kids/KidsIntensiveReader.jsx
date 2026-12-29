import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { mediaUrl } from '../../api/client';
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

const INTENSIVE_MODES = [
  { key: 'point', label: '自动连读', hint: '读完本页自动翻页', bg: 'linear-gradient(135deg,#fff3e6,#ffedd5)' },
  { key: 'follow', label: '绘本跟读', hint: '读完暂停弹出录音', bg: 'linear-gradient(135deg,#e0f2fe,#ede9fe)' },
  { key: 'sentence', label: '逐句字幕', hint: '自动展开底部字幕', bg: 'linear-gradient(135deg,#ecfdf5,#fef3c7)' },
];

function renderClickableText(text, pageNo, contextPatches, onWordClick) {
  if (!text) return null;
  const pagePatch = contextPatches?.[String(pageNo)] || {};
  return text.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g).map((part, idx) => {
    if (/^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(part)) {
      const clean = part.replace(/^['’]+|['’]+$/g, '');
      const patch = pagePatch[clean.toLowerCase()];
      return (
        <button
          key={idx}
          type="button"
          className="cl-word-btn"
          onClick={() => onWordClick({ word: clean, pageNo, contextSentence: text, patch })}
        >
          {part}
        </button>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function KidsIntensiveReader({
  book,
  slides = [],
  slideIndex = 0,
  onSelectSlide,
  canPrev,
  canNext,
  onPrev,
  onNext,
  backTarget,
  track,
  canToggleTrack,
  onToggleTrack,
  isFavorite,
  onToggleFavorite,
  onOpenStudy,
  onOpenListen,
  player,
  preferences,
  updatePreferences,
  contextPatches,
  onWordClick,
}) {
  const navigate = useNavigate();
  const [readerPrefs, setReaderPrefs] = useState(() =>
    loadKidsReaderPrefs(preferences.playbackRate || 1.0, preferences.captionMode !== 'en')
  );
  const [hintOpen, setHintOpen] = useState(() => loadKidsReaderPrefs().readMode === 'sentence');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [recOpen, setRecOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [toastMsg, setToastMsg] = useState('');
  const [imgAr, setImgAr] = useState(1.3333);
  const [portraitMode, setPortraitMode] = useState(false);
  const touchStartX = useRef(null);
  const hideTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2000);
  };

  useEffect(() => {
    clearTimeout(hideTimerRef.current);
    if (player.isPlaying && controlsVisible && !settingsOpen && !tocOpen && !recOpen) {
      hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3800);
    }
    return () => clearTimeout(hideTimerRef.current);
  }, [player.isPlaying, controlsVisible, settingsOpen, tocOpen, recOpen]);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  useEffect(() => () => {
    setNativeOrientation('landscape');
  }, []);

  const isPortraitBook = imgAr > 0 && imgAr < 0.92;
  const toggleOrientation = () => {
    setPortraitMode((prev) => {
      const next = !prev;
      setNativeOrientation(next ? 'portrait' : 'landscape');
      showToast(next ? '已切换竖屏阅读，退出自动恢复横屏' : '已恢复横屏阅读');
      return next;
    });
  };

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
    [slideIndex + 1, slideIndex + 2, slideIndex - 1].forEach((idx) => {
      const s = slides[idx];
      if (!s?.imagePath) return;
      const img = new Image();
      img.src = mediaUrl(s.imagePath);
    });
  }, [slideIndex, slides]);

  const current = slides[slideIndex] || slides[0];
  if (!current) return null;

  const imgSrc = current.imagePath ? mediaUrl(current.imagePath) : '';
  const displayEn = current.textEn || (current.kind === 'cover' ? book.title : '');
  const displayCn = current.textZh || (current.kind === 'cover' ? `${book.seriesTitle} #${book.number}` : '');

  const handleApplySettings = (next) => {
    const prev = readerPrefs;
    setReaderPrefs(next);
    saveKidsReaderPrefs(next);
    if (player.audioRef?.current) player.audioRef.current.playbackRate = next.rate;
    if (next.readMode === 'follow') {
      setRecOpen(true);
    } else if (next.readMode === 'sentence') {
      setRecOpen(false);
      setHintOpen(true);
    } else {
      setRecOpen(false);
    }
    if (next.fontSize !== prev.fontSize || next.showZh !== prev.showZh) {
      setHintOpen(true);
    }
    const modeNames = { point: '自动连读', follow: '绘本跟读', sentence: '逐句字幕' };
    const fontNames = { sm: '小字', md: '中字', lg: '大字' };
    showToast(`${modeNames[next.readMode] || '已保存'} · ${next.rate}x · ${fontNames[next.fontSize] || '中字'} · 中文${next.showZh ? '开' : '关'}`);
    updatePreferences({
      playbackRate: next.rate,
      captionMode: next.showZh ? 'bilingual' : 'en',
      autoTurnPage: next.readMode !== 'follow',
    }).catch(() => {});
  };

  const pokeControls = () => {
    setControlsVisible(true);
    clearTimeout(hideTimerRef.current);
    if (player.isPlaying && !settingsOpen && !tocOpen && !recOpen) {
      hideTimerRef.current = setTimeout(() => setControlsVisible(false), 3800);
    }
  };

  return (
    <div
      className={`kids-root kids-reader-shell ${controlsVisible ? '' : 'controls-hidden'} ${hintOpen ? 'hint-open' : ''}`}
      onTouchStart={(e) => { touchStartX.current = e.touches?.[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = (e.changedTouches?.[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (dx > 50 && canPrev) onPrev();
        else if (dx < -50 && canNext) onNext();
      }}
    >
      {toastMsg && <div className="kids-reader-toast" role="status">{toastMsg}</div>}
      <div className="kids-reader-stage" onClick={() => setControlsVisible((v) => !v)}>
        <button type="button" className="kids-flip-zone prev" disabled={!canPrev} onClick={(e) => { e.stopPropagation(); onPrev(); }} aria-label="上一页">
          <ArrowLeftIcon size={28} />
        </button>
        <div className="kids-reader-img-box" style={{ '--img-ar': imgAr }}>
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={current.title || book.title}
              className="kids-reader-img"
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                if (w > 0 && h > 0) setImgAr(w / h);
              }}
            />
          ) : (
            <div style={{ padding: 24, fontSize: 18, fontWeight: 700 }}>{book.title}</div>
          )}
        </div>
        <button type="button" className="kids-flip-zone next" disabled={!canNext} onClick={(e) => { e.stopPropagation(); onNext(); }} aria-label="下一页">
          <ArrowRightIcon size={28} />
        </button>
      </div>

      <div className="kids-corner-tl" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        <Link to={backTarget} className="kids-float-circle" aria-label="返回书架">
          <ArrowLeftIcon size={22} />
        </Link>
        <div className="kids-mode-group">
          <button type="button" className={`kids-mode-tile ${!recOpen ? 'active' : ''}`} onClick={() => setRecOpen(false)}>
            <KidsStageIcon kind="read" size={18} />
            <span>阅读</span>
          </button>
          <button type="button" className={`kids-mode-tile ${recOpen ? 'active' : ''}`} onClick={() => setRecOpen((v) => !v)}>
            <KidsStageIcon kind="mic" size={18} />
            <span>录音</span>
          </button>
          <button type="button" className="kids-mode-tile" onClick={() => { setNativeOrientation('landscape'); onOpenStudy(); }}>
            <KidsStageIcon kind="study" size={18} />
            <span>精讲</span>
          </button>
          {(book.animAudioPath || book.dubAudioPath) && onOpenListen && (
            <button type="button" className="kids-mode-tile" onClick={() => { setNativeOrientation('landscape'); onOpenListen(); }}>
              <KidsStageIcon kind="audio" size={18} />
              <span>快乐听</span>
            </button>
          )}
          {book.linkedCourse?.hasVideo && (
            <button
              type="button"
              className="kids-mode-tile"
              onClick={() => {
                setNativeOrientation('landscape');
                navigate(`/courses/${book.linkedCourse.mediaId}/lessons/${book.linkedCourse.lessonId}`);
              }}
            >
              <KidsStageIcon kind="video" size={18} />
              <span>动画</span>
            </button>
          )}
        </div>
      </div>

      <div className="kids-corner-tr" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        <button type="button" className="kids-float-tile primary" onClick={player.togglePlay} aria-label={player.isPlaying ? '暂停朗读' : '朗读本页'}>
          {player.isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
          <span>听</span>
        </button>
        {canToggleTrack && (
          <button type="button" className="kids-float-tile" onClick={onToggleTrack} aria-label="切换音轨">
            <KidsStageIcon kind={track === 'anim' ? 'audio' : 'mic'} size={18} />
            <span>{track === 'anim' ? '原声' : '旁白'}</span>
          </button>
        )}
        <button type="button" className={`kids-float-tile ${isFavorite ? 'active' : ''}`} onClick={onToggleFavorite} aria-label="收藏绘本">
          <KidsStageIcon kind="fav" size={18} />
          <span>收藏</span>
        </button>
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
        <button type="button" className="kids-float-tile" onClick={() => setSettingsOpen(true)} aria-label="阅读设置">
          <KidsStageIcon kind="settings" size={18} />
          <span>设置</span>
        </button>
      </div>

      <div className="kids-corner-bl" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        <button type="button" className="kids-float-circle" onClick={() => setTocOpen(true)} aria-label="页码目录">
          <KidsStageIcon kind="toc" size={16} />
          <span>目录</span>
        </button>
        <button type="button" className="kids-float-circle" onClick={player.replayCurrent} aria-label="复读本页">
          <ReplayIcon size={15} />
          <span>本页</span>
        </button>
      </div>

      <button
        type="button"
        className="kids-page-indicator"
        onClick={(e) => { e.stopPropagation(); pokeControls(); }}
        aria-label="页码与呼出控制栏"
      >
        {current.kind === 'cover' ? '封面' : current.kind === 'back' ? '封底' : `第 ${slideIndex + 1}/${slides.length} 页`}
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
              {displayEn ? renderClickableText(displayEn, current.pageNo || 0, contextPatches, onWordClick) : '（本页为插图页）'}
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
              <strong style={{ fontSize: 15 }}>{book.title}</strong>
              <button type="button" className="kids-modal-close" style={{ position: 'static' }} onClick={() => setTocOpen(false)} aria-label="关闭目录">
                <CloseIcon size={18} />
              </button>
            </div>
            <div className="kids-toc-grid">
              {slides.map((s, idx) => (
                <button
                  key={`${s.kind}-${s.pageNo || idx}`}
                  type="button"
                  className={`kids-toc-item ${idx === slideIndex ? 'active' : ''}`}
                  onClick={() => { onSelectSlide(idx); setTocOpen(false); }}
                >
                  {s.kind === 'cover' ? '封面' : s.kind === 'back' ? '封底' : `第 ${s.pageNo} 页`}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="kids-btn-cancel"
                style={{ flex: 1, minHeight: 38, fontSize: 13 }}
                disabled={!book.prevBook}
                onClick={() => { setTocOpen(false); navigate(`/read/${book.prevBook.id}`, { state: { backTo: backTarget } }); }}
              >
                上一册
              </button>
              <button
                type="button"
                className="kids-btn-confirm"
                style={{ flex: 1, minHeight: 38, fontSize: 13 }}
                disabled={!book.nextBook}
                onClick={() => { setTocOpen(false); navigate(`/read/${book.nextBook.id}`, { state: { backTo: backTarget } }); }}
              >
                下一册
              </button>
            </div>
          </aside>
        </div>
      )}

      <KidsRecorderBar
        open={recOpen}
        onClose={() => setRecOpen(false)}
        pageKey={`${book.id}-${slideIndex}`}
        onPlayReference={player.replayCurrent}
      />

      <KidsReaderSettingsModal
        open={settingsOpen}
        initialValues={readerPrefs}
        modeOptions={INTENSIVE_MODES}
        onClose={() => setSettingsOpen(false)}
        onConfirm={handleApplySettings}
      />
    </div>
  );
}
