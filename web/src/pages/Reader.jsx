import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookOpenIcon,
  FilmIcon,
  HeartIcon,
  MaximizeIcon,
  MicIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  SlidersIcon,
  VolumeIcon,
} from '../components/Icons';
import BookStage from '../components/reader/BookStage';
import KidsIntensiveReader from '../components/kids/KidsIntensiveReader';
import ReaderSettingsModal from '../components/reader/ReaderSettingsModal';
import StudyPanel from '../components/reader/StudyPanel';
import WordLookupModal from '../components/reader/WordLookupModal';
import { useAuth } from '../context/AuthContext';
import { useBookAudioPlayer } from '../hooks/useBookAudioPlayer';
import { useViewport } from '../hooks/useViewport';
import { buildReaderSlides, buildSpreads, findSpreadIndexForPage, formatSec } from '../utils/readerModel';
import { getSavedShelfBackUrl, markShelfPendingRestore } from '../utils/shelfPosition';
import './Reader.css';

export default function Reader() {
  const { bookId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const backTarget = location.state?.backTo || getSavedShelfBackUrl() || '/books';
  const { preferences, updatePreferences } = useAuth();
  const vp = useViewport();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [track, setTrack] = useState(preferences.defaultTrack || 'dub');
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [studyOpen, setStudyOpen] = useState(vp.isDesktop);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const startTimeRef = useRef(Date.now());
  const nativeFsEnteredRef = useRef(false);

  useEffect(() => {
    if (vp.isKidsLandscape) setStudyOpen(false);
  }, [vp.isKidsLandscape]);

  const toggleFullscreen = useCallback(async () => {
    const doc = document;
    const root = doc.documentElement;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;

    if (!isFullscreen) {
      setIsFullscreen(true);
      setStudyOpen(false);
      try {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
          nativeFsEnteredRef.current = true;
        } else if (root.webkitRequestFullscreen) {
          root.webkitRequestFullscreen();
          nativeFsEnteredRef.current = true;
        }
      } catch {
        nativeFsEnteredRef.current = false;
      }
    } else {
      setIsFullscreen(false);
      nativeFsEnteredRef.current = false;
      try {
        if (fsEl && doc.exitFullscreen) await doc.exitFullscreen();
        else if (fsEl && doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      } catch {
        // ignore exit error
      }
    }
  }, [isFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (!fsEl && nativeFsEnteredRef.current) {
        nativeFsEnteredRef.current = false;
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const isSpread = useMemo(() => {
    if (vp.isPhone || vp.isKidsLandscape) return false;
    if (preferences.layoutMode === 'single') return false;
    if (preferences.layoutMode === 'spread') return true;
    return vp.isDesktop || (vp.isTablet && vp.isLandscape);
  }, [vp.isPhone, vp.isKidsLandscape, vp.isDesktop, vp.isTablet, vp.isLandscape, preferences.layoutMode]);

  const slides = useMemo(
    () => buildReaderSlides(detail?.book, detail?.pages),
    [detail]
  );
  const spreads = useMemo(() => buildSpreads(slides, isSpread), [slides, isSpread]);
  const safeSpreadIndex = Math.min(spreadIndex, Math.max(0, spreads.length - 1));
  const currentSpread = spreads[safeSpreadIndex] || [];

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setLookupQuery(null);
    startTimeRef.current = Date.now();

    apiFetch(`/api/books/${encodeURIComponent(bookId)}`)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setIsFavorite(Boolean(res.book?.isFavorite));
        const initTrack = res.progress?.lastTrack || preferences.defaultTrack || 'dub';
        setTrack(initTrack);
        const queryPage = Number(searchParams.get('page') || 0);
        const targetPage = queryPage > 0 ? queryPage : res.progress?.lastPage || 0;
        const initSlides = buildReaderSlides(res.book, res.pages);
        const initSpreads = buildSpreads(initSlides, isSpread);
        setSpreadIndex(findSpreadIndexForPage(initSpreads, targetPage));
      })
      .catch((err) => {
        if (active) setError(err?.message || '绘本加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookId]);

  const handleSyncSpread = useCallback((nextIdx) => {
    setSpreadIndex(nextIdx);
  }, []);

  const player = useBookAudioPlayer({
    book: detail?.book,
    spreads,
    spreadIndex: safeSpreadIndex,
    track,
    playbackRate: preferences.playbackRate,
    autoTurnPage: preferences.autoTurnPage,
    onSyncSpread: handleSyncSpread,
  });

  // Preload adjacent spreads' images
  useEffect(() => {
    const neighbors = [spreads[safeSpreadIndex - 1], spreads[safeSpreadIndex + 1]].filter(Boolean);
    for (const pair of neighbors) {
      for (const s of pair) {
        if (s.imagePath) {
          const img = new Image();
          img.src = mediaUrl(s.imagePath);
        }
      }
    }
  }, [spreads, safeSpreadIndex]);

  // Report reading progress (debounced on spread/track changes)
  useEffect(() => {
    if (!detail?.book) return;
    const storySlides = currentSpread.filter((s) => s.kind === 'story');
    const lastStoryPageNo = detail.pages?.[detail.pages.length - 1]?.pageNo || 0;
    const currentPageNo = storySlides[storySlides.length - 1]?.pageNo ?? currentSpread[0]?.pageNo ?? 0;
    const reachedEnd =
      safeSpreadIndex >= spreads.length - 1 ||
      (lastStoryPageNo > 0 && currentPageNo >= lastStoryPageNo);

    const timer = setTimeout(() => {
      const elapsedSec = Math.max(0, Math.round((Date.now() - startTimeRef.current) / 1000));
      startTimeRef.current = Date.now();
      apiFetch(`/api/user/progress/${encodeURIComponent(detail.book.id)}`, {
        method: 'PUT',
        body: {
          lastPage: currentPageNo,
          lastTrack: track,
          lastPositionSec: player.currentTime || 0,
          completed: reachedEnd,
          addDurationSec: Math.min(elapsedSec, 300),
        },
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [detail, safeSpreadIndex, track, currentSpread, spreads.length]);

  const navigateToSpread = useCallback(
    (nextIdx) => {
      const clamped = Math.max(0, Math.min(spreads.length - 1, nextIdx));
      if (clamped === safeSpreadIndex) return;
      setSpreadIndex(clamped);
      player.syncAudioOnManualTurn(clamped);
    },
    [spreads.length, safeSpreadIndex, player]
  );

  const goPrev = useCallback(() => {
    navigateToSpread(safeSpreadIndex - 1);
  }, [navigateToSpread, safeSpreadIndex]);

  const goNext = useCallback(() => {
    navigateToSpread(safeSpreadIndex + 1);
  }, [navigateToSpread, safeSpreadIndex]);

  const handleWordLookup = useCallback(
    (query) => {
      if (query) player.pause();
      setLookupQuery(query);
    },
    [player]
  );

  const toggleStudyPanel = useCallback(() => {
    setStudyOpen((prev) => {
      const next = !prev;
      if (next) player.pause();
      return next;
    });
  }, [player]);

  // Keyboard shortcuts for desktop/tablet with keyboard
  useEffect(() => {
    const onKey = (e) => {
      if (lookupQuery || settingsOpen) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
      else if (e.key === ' ') { e.preventDefault(); player.togglePlay(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); player.replayCurrent(); }
      else if (e.key === '1') updatePreferences({ captionMode: 'bilingual' });
      else if (e.key === '2') updatePreferences({ captionMode: 'en' });
      else if (e.key === '3') updatePreferences({ captionMode: 'off' });
      else if (e.key === 's' || e.key === 'S') toggleStudyPanel();
      else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFullscreen(); }
      else if (e.key === 'Escape' && isFullscreen) { toggleFullscreen(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lookupQuery, settingsOpen, goPrev, goNext, player, updatePreferences, toggleStudyPanel, toggleFullscreen, isFullscreen]);

  const toggleFavorite = async () => {
    if (!detail?.book) return;
    const nextFav = !isFavorite;
    setIsFavorite(nextFav);
    try {
      await apiFetch(`/api/user/favorites/${encodeURIComponent(detail.book.id)}`, {
        method: nextFav ? 'POST' : 'DELETE',
      });
    } catch {
      setIsFavorite(!nextFav);
    }
  };

  if (loading) {
    return (
      <div className={vp.isKidsLandscape ? 'kids-root kids-loading-screen' : 'reader-shell lr-loading-box'} role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在打开绘本…</span>
      </div>
    );
  }

  if (error || !detail?.book) {
    return (
      <div className="reader-shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <p style={{ color: 'var(--danger)' }}>{error || '绘本不存在'}</p>
        <Link to={backTarget} onClick={markShelfPendingRestore} className="r-icon-btn active">
          返回绘本馆
        </Link>
      </div>
    );
  }

  const book = detail.book;
  const canToggleTrack = Boolean(book.dubAudioPath && book.animAudioPath);
  const handleToggleTrack = () => {
    if (!canToggleTrack) return;
    const nextTrack = track === 'anim' ? 'dub' : 'anim';
    setTrack(nextTrack);
    updatePreferences({ defaultTrack: nextTrack });
  };
  const unalignedNotice =
    !player.hasTiming && currentSpread.some((s) => s.kind === 'story')
      ? `当前「${track === 'anim' ? '原声' : '旁白'}」暂未逐页对齐，支持整册连续播放（自动翻页已暂停）`
      : '';
  const bannerNotice = player.notice || unalignedNotice;
  const isPhoneLandscape = vp.isPhoneLandscape;

  if (vp.isKidsLandscape) {
    return (
      <>
        <audio
          ref={player.audioRef}
          src={player.audioSrc}
          preload="metadata"
          onLoadedMetadata={player.handleLoadedMetadata}
          onTimeUpdate={player.handleTimeUpdate}
          onEnded={() => player.setIsPlaying(false)}
        />
        <KidsIntensiveReader
          book={book}
          slides={slides}
          slideIndex={safeSpreadIndex}
          onSelectSlide={setSpreadIndex}
          canPrev={safeSpreadIndex > 0}
          canNext={safeSpreadIndex < spreads.length - 1}
          onPrev={goPrev}
          onNext={goNext}
          backTarget={backTarget}
          track={track}
          canToggleTrack={canToggleTrack}
          onToggleTrack={handleToggleTrack}
          isFavorite={isFavorite}
          onToggleFavorite={toggleFavorite}
          onOpenStudy={toggleStudyPanel}
          player={player}
          preferences={preferences}
          updatePreferences={updatePreferences}
          contextPatches={detail.contextPatches}
          onWordClick={handleWordLookup}
        />
        <StudyPanel
          book={book}
          spread={currentSpread}
          open={studyOpen}
          docked={false}
          onClose={() => setStudyOpen(false)}
          onWordClick={handleWordLookup}
        />
        <WordLookupModal
          query={lookupQuery}
          bookId={book.id}
          onClose={() => setLookupQuery(null)}
        />
      </>
    );
  }

  return (
    <div className={`reader-shell ${isPhoneLandscape ? 'is-phone-landscape' : ''} ${isFullscreen ? 'is-immersive' : ''}`}>
      <audio
        ref={player.audioRef}
        src={player.audioSrc}
        preload="metadata"
        onLoadedMetadata={player.handleLoadedMetadata}
        onTimeUpdate={player.handleTimeUpdate}
        onEnded={() => player.setIsPlaying(false)}
      />

      {isFullscreen ? (
        <button
          type="button"
          className="floating-exit-fs"
          onClick={toggleFullscreen}
          aria-label="退出全屏"
          title="退出全屏 (Esc / F)"
        >
          <MinimizeIcon size={18} />
          <span>退出全屏</span>
        </button>
      ) : (
        <header className="reader-topbar">
          <div className="reader-top-left">
            <Link to={backTarget} onClick={markShelfPendingRestore} className="r-icon-btn" aria-label="返回书架">
              <ArrowLeftIcon size={18} />
              {!vp.isPhone && <span>书架</span>}
            </Link>
            <div className="reader-title-wrap">
              <h1>{book.title}</h1>
              <span>
                {book.seriesTitle} #{book.number} · {safeSpreadIndex + 1}/{spreads.length}
              </span>
            </div>
          </div>

          <div className="reader-top-right">
            <button
              type="button"
              className={`r-icon-btn ${isFavorite ? 'is-fav' : ''}`}
              onClick={toggleFavorite}
              aria-label={isFavorite ? '取消收藏' : '收藏绘本'}
            >
              <HeartIcon size={18} filled={isFavorite} />
            </button>
            <button
              type="button"
              className={`r-icon-btn ${studyOpen ? 'active' : ''}`}
              onClick={toggleStudyPanel}
              aria-label="词句精讲"
            >
              <BookOpenIcon size={18} />
              {!vp.isPhone && <span>精讲</span>}
            </button>
            {book.linkedCourse && (
              <button
                type="button"
                className="r-icon-btn"
                onClick={() =>
                  navigate(`/courses/${book.linkedCourse.mediaId}/lessons/${book.linkedCourse.lessonId}`)
                }
                title="前往原版动画与课后测验"
                aria-label="原版动画与测验"
              >
                <FilmIcon size={18} />
                {!vp.isPhone && <span>{book.linkedCourse.hasExam ? '动画/测验' : '原版动画'}</span>}
              </button>
            )}
            <button
              type="button"
              className="r-icon-btn"
              onClick={() => setSettingsOpen(true)}
              aria-label="阅读设置"
            >
              <SlidersIcon size={18} />
              {!vp.isPhone && <span>设置</span>}
            </button>
            <button
              type="button"
              className="r-icon-btn"
              onClick={toggleFullscreen}
              aria-label="全屏阅读"
              title="全屏阅读 (F)"
            >
              <MaximizeIcon size={18} />
              {!vp.isPhone && <span>全屏</span>}
            </button>
          </div>
        </header>
      )}

      {bannerNotice && <div className="reader-notice-bar">{bannerNotice}</div>}

      <div className="reader-body">
        <BookStage
          spread={currentSpread}
          canPrev={safeSpreadIndex > 0}
          canNext={safeSpreadIndex < spreads.length - 1}
          onPrev={goPrev}
          onNext={goNext}
          captionMode={preferences.captionMode}
          activePageNo={player.activePageNo}
          contextPatches={detail.contextPatches}
          onWordClick={handleWordLookup}
          isPhoneLandscape={isPhoneLandscape}
        />

        <StudyPanel
          book={book}
          spread={currentSpread}
          open={studyOpen}
          docked={vp.isDesktop}
          onClose={() => setStudyOpen(false)}
          onWordClick={handleWordLookup}
        />
      </div>

      <footer className="reader-controls">
        <div className="reader-progress-row">
          <span>{formatSec(player.currentTime)}</span>
          <input
            type="range"
            className="reader-scrubber"
            min={0}
            max={Math.max(1, player.duration || 1)}
            step={0.1}
            value={Math.min(player.currentTime, player.duration || 1)}
            onChange={(e) => player.seekTo(Number(e.target.value))}
            aria-label="音频进度条"
          />
          <span>{formatSec(player.duration)}</span>
        </div>

        <div className="reader-actions-row">
          <div className="ctrl-group ctrl-main-row">
            <button
              type="button"
              className="dock-btn dock-icon-btn"
              onClick={goPrev}
              disabled={safeSpreadIndex <= 0}
              aria-label="上一页"
            >
              <ArrowLeftIcon size={18} />
            </button>
            <button type="button" className="dock-btn play-main-btn" onClick={player.togglePlay}>
              {player.isPlaying ? <PauseIcon size={17} /> : <PlayIcon size={17} />}
              <span>{player.isPlaying ? '暂停' : '朗读'}</span>
            </button>
            <button
              type="button"
              className="dock-btn dock-icon-btn"
              onClick={player.replayCurrent}
              aria-label="重听本页"
              title="重听本页 (R)"
            >
              <ReplayIcon size={17} />
            </button>
            <button
              type="button"
              className="dock-btn dock-icon-btn"
              onClick={goNext}
              disabled={safeSpreadIndex >= spreads.length - 1}
              aria-label="下一页"
            >
              <ArrowRightIcon size={18} />
            </button>
            <button
              type="button"
              className={`dock-btn track-toggle-btn ${track === 'anim' ? 'is-anim' : 'is-dub'}`}
              disabled={!canToggleTrack}
              onClick={handleToggleTrack}
              aria-label={`当前${track === 'anim' ? '原声' : '旁白'}，点击切换为${track === 'anim' ? '旁白' : '原声'}`}
              title={canToggleTrack ? `当前${track === 'anim' ? '原声' : '旁白'}，点击切换` : '仅支持当前音轨'}
            >
              {track === 'anim' ? <VolumeIcon size={15} /> : <MicIcon size={15} />}
              <span>{track === 'anim' ? '原声' : '旁白'}</span>
            </button>
          </div>

          {book.nextBook && !vp.isPhone && (
            <div className="ctrl-group">
              <button
                type="button"
                className="dock-btn dock-next-btn"
                onClick={() => navigate(`/read/${book.nextBook.id}`, { state: { backTo: backTarget } })}
                title={`下一册：${book.nextBook.title}`}
              >
                <span>下一册</span>
              </button>
            </div>
          )}
        </div>
      </footer>

      <WordLookupModal
        query={lookupQuery}
        bookId={book.id}
        onClose={() => setLookupQuery(null)}
      />

      <ReaderSettingsModal
        open={settingsOpen}
        preferences={preferences}
        onUpdate={updatePreferences}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
