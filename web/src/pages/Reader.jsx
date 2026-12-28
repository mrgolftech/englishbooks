import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch, mediaUrl } from '../api/client';
import KidsIntensiveReader from '../components/kids/KidsIntensiveReader';
import StudyPanel from '../components/reader/StudyPanel';
import WordLookupModal from '../components/reader/WordLookupModal';
import { useAuth } from '../context/AuthContext';
import { useBookAudioPlayer } from '../hooks/useBookAudioPlayer';
import { buildReaderSlides, buildSpreads, findSpreadIndexForPage } from '../utils/readerModel';

export default function Reader() {
  const { bookId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const backTarget = location.state?.backTo || '/courses?section=intensive-books';
  const { preferences, updatePreferences } = useAuth();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [track, setTrack] = useState(preferences.defaultTrack || 'dub');
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState(null);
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
        setTrack(res.progress?.lastTrack || preferences.defaultTrack || 'dub');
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

  const goPrev = useCallback(() => navigateToSpread(safeSpreadIndex - 1), [navigateToSpread, safeSpreadIndex]);
  const goNext = useCallback(() => navigateToSpread(safeSpreadIndex + 1), [navigateToSpread, safeSpreadIndex]);

  const handleWordLookup = useCallback((query) => {
    if (query) player.pause();
    setLookupQuery(query);
  }, [player]);

  const toggleStudyPanel = useCallback(() => {
    setStudyOpen((prev) => {
      const next = !prev;
      if (next) player.pause();
      return next;
    });
  }, [player]);

  useEffect(() => {
    const onKey = (e) => {
      if (lookupQuery) return;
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
  }, [lookupQuery, goPrev, goNext, player, toggleStudyPanel]);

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
      <WordLookupModal query={lookupQuery} bookId={book.id} onClose={() => setLookupQuery(null)} />
    </>
  );
}
