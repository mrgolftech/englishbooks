import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import KidsIntensiveListenStage from '../components/kids/KidsIntensiveListenStage';
import KidsIntensiveReader from '../components/kids/KidsIntensiveReader';
import StudyPanel from '../components/reader/StudyPanel';
import WordLookupModal from '../components/reader/WordLookupModal';
import { useAuth } from '../context/AuthContext';
import { useBookAudioPlayer } from '../hooks/useBookAudioPlayer';
import { buildReaderSlides, buildSpreads, findSpreadIndexForPage } from '../utils/readerModel';
import '../styles/kids/shelf.css';

export default function Reader() {
  const { bookId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const backTarget = location.state?.backTo || '/courses?section=intensive-books';
  const isListenMode = searchParams.get('mode') === 'audio';
  const autoPlayListen = searchParams.get('autoplay') === '1';
  const queryTrack = searchParams.get('track');
  const { preferences, updatePreferences } = useAuth();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [track, setTrack] = useState(preferences.defaultTrack || 'dub');
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState(null);
  const [listenPageNo, setListenPageNo] = useState(0);
  const [pauseListenTick, setPauseListenTick] = useState(0);
  const startTimeRef = useRef(Date.now());

  const slides = useMemo(() => buildReaderSlides(detail?.book, detail?.pages), [detail]);
  const spreads = useMemo(() => buildSpreads(slides, false), [slides]);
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
        const rawPref = queryTrack === 'anim' || queryTrack === 'dub'
          ? queryTrack
          : searchParams.get('mode') === 'audio' && res.book?.animAudioPath
            ? 'anim'
            : res.progress?.lastTrack || preferences.defaultTrack || 'dub';
        const initTrack =
          rawPref === 'anim' && !res.book?.animAudioPath && res.book?.dubAudioPath
            ? 'dub'
            : rawPref === 'dub' && !res.book?.dubAudioPath && res.book?.animAudioPath
              ? 'anim'
              : rawPref;
        setTrack(initTrack);
        setListenPageNo(0);
        const queryPage = Number(searchParams.get('page') || 0);
        const targetPage = queryPage > 0 ? queryPage : res.progress?.lastPage || 0;
        const initSlides = buildReaderSlides(res.book, res.pages);
        const initSpreads = buildSpreads(initSlides, false);
        setSpreadIndex(findSpreadIndexForPage(initSpreads, targetPage));
      })
      .catch((err) => {
        if (active) setError(err?.message || '绘本加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [bookId]);

  const handleSyncSpread = useCallback((nextIdx) => setSpreadIndex(nextIdx), []);

  const player = useBookAudioPlayer({
    book: detail?.book,
    spreads,
    spreadIndex: safeSpreadIndex,
    track,
    playbackRate: preferences.playbackRate,
    autoTurnPage: preferences.autoTurnPage,
    onSyncSpread: handleSyncSpread,
  });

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

  useEffect(() => {
    if (!detail?.book || isListenMode) return;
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
          lastPositionSec: player.getCurrentTime() || 0,
          completed: reachedEnd,
          addDurationSec: Math.min(elapsedSec, 300),
        },
      }).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [detail, isListenMode, safeSpreadIndex, track, currentSpread, spreads.length]);

  const navigateToSpread = useCallback(
    (nextIdx) => {
      const clamped = Math.max(0, Math.min(spreads.length - 1, nextIdx));
      if (clamped === safeSpreadIndex) return;
      setSpreadIndex(clamped);
      player.syncAudioOnManualTurn(clamped);
    },
    [spreads.length, safeSpreadIndex, player]
  );

  const goPrev = useCallback(() => navigateToSpread(safeSpreadIndex - 1), [navigateToSpread, safeSpreadIndex]);
  const goNext = useCallback(() => navigateToSpread(safeSpreadIndex + 1), [navigateToSpread, safeSpreadIndex]);

  const handleWordLookup = useCallback((query) => {
    if (query) {
      if (isListenMode) setPauseListenTick((n) => n + 1);
      else player.pause();
    }
    setLookupQuery(query);
  }, [isListenMode, player]);

  const toggleStudyPanel = useCallback(() => {
    setStudyOpen((prev) => {
      const next = !prev;
      if (next) {
        if (isListenMode) setPauseListenTick((n) => n + 1);
        else player.pause();
      }
      return next;
    });
  }, [isListenMode, player]);

  useEffect(() => {
    const onKey = (e) => {
      if (lookupQuery || isListenMode) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
      else if (e.key === ' ') { e.preventDefault(); player.togglePlay(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); player.replayCurrent(); }
      else if (e.key === 's' || e.key === 'S') toggleStudyPanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lookupQuery, isListenMode, goPrev, goNext, player, toggleStudyPanel]);

  const toggleFavorite = async () => {
    if (!detail?.book) return;
    const nextFav = !isFavorite;
    setIsFavorite(nextFav);
    try {
      await apiFetch(`/api/user/favorites/${encodeURIComponent(detail.book.id)}`, { method: nextFav ? 'POST' : 'DELETE' });
    } catch {
      setIsFavorite(!nextFav);
    }
  };

  if (loading) {
    return (
      <div className="kids-root kids-loading-screen" role="status" aria-live="polite">
        <span className="lr-spinner" aria-hidden="true" />
        <span>正在打开绘本…</span>
      </div>
    );
  }
  if (error || !detail?.book) {
    return (
      <div className="kids-root kids-loading-screen" role="alert">
        <span style={{ color: 'var(--danger)' }}>{error || '绘本不存在'}</span>
        <Link to={backTarget} className="kids-pill-btn">返回动画精讲</Link>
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
  const openListenMode = () => {
    player.pause();
    const next = new URLSearchParams(searchParams);
    next.set('mode', 'audio');
    if (book.animAudioPath && queryTrack !== 'dub') {
      setTrack('anim');
      next.set('track', 'anim');
    }
    next.delete('autoplay');
    setSearchParams(next, { replace: true });
  };
  const exitListenMode = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('mode');
    next.delete('autoplay');
    next.delete('track');
    setSearchParams(next, { replace: true });
  };

  return (
    <>
      {!isListenMode && (
        <audio
          ref={player.audioRef}
          src={player.audioSrc}
          preload="metadata"
          onLoadedMetadata={player.handleLoadedMetadata}
          onTimeUpdate={player.handleTimeUpdate}
          onEnded={() => player.setIsPlaying(false)}
        />
      )}
      {isListenMode ? (
        <KidsIntensiveListenStage
          book={book}
          pages={detail.pages}
          animCaptions={detail.animCaptions}
          contextPatches={detail.contextPatches}
          backTarget={backTarget}
          track={track}
          canToggleTrack={canToggleTrack}
          autoPlayOnLoad={autoPlayListen}
          initialRate={preferences.playbackRate || 1}
          onSelectTrack={(nextTrack) => {
            setTrack(nextTrack);
            const next = new URLSearchParams(searchParams);
            next.set('track', nextTrack);
            setSearchParams(next, { replace: true });
          }}
          onExitListen={exitListenMode}
          onOpenStudy={toggleStudyPanel}
          onOpenAnim={() => {
            if (book.linkedCourse) {
              navigate(`/courses/${book.linkedCourse.mediaId}/lessons/${book.linkedCourse.lessonId}`);
            }
          }}
          onNavigateBook={(nextBookId, opts = {}) => {
            const qs = new URLSearchParams({ mode: 'audio' });
            if (opts.autoplay) qs.set('autoplay', '1');
            if (opts.track) qs.set('track', opts.track);
            navigate(`/read/${nextBookId}?${qs.toString()}`, { state: { backTo: backTarget }, replace: true });
          }}
          onWordClick={handleWordLookup}
          onActivePageChange={setListenPageNo}
          onRateChange={(nextRate) => updatePreferences({ playbackRate: nextRate }).catch(() => {})}
          overlayOpen={studyOpen || Boolean(lookupQuery)}
          pauseTick={pauseListenTick}
        />
      ) : (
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
          onOpenListen={openListenMode}
          player={player}
          preferences={preferences}
          updatePreferences={updatePreferences}
          contextPatches={detail.contextPatches}
          onWordClick={handleWordLookup}
          onActivePageChange={setListenPageNo}
          onRateChange={(nextRate) => updatePreferences({ playbackRate: nextRate }).catch(() => {})}
          overlayOpen={studyOpen || Boolean(lookupQuery)}
          pauseTick={pauseListenTick}
        />
      )}
      <StudyPanel
        book={book}
        spread={
          isListenMode && listenPageNo > 0
            ? (spreads.find((pair) => pair.some((s) => s.pageNo === listenPageNo)) || currentSpread)
            : currentSpread
        }
        open={studyOpen}
        docked={false}
        onClose={() => setStudyOpen(false)}
        onWordClick={handleWordLookup}
      />
      <WordLookupModal query={lookupQuery} bookId={book.id} onClose={() => setLookupQuery(null)} />
    </>
  );
}
