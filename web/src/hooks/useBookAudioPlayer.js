import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mediaUrl } from '../api/client';

function getPageTiming(slide, track) {
  if (!slide || slide.kind !== 'story' || slide.isSilent) return null;
  const start = track === 'anim' ? slide.animStart : slide.dubStart;
  const end = track === 'anim' ? slide.animEnd : slide.dubEnd;
  if (typeof start !== 'number') return null;
  return { start, end: typeof end === 'number' && end > start ? end : null };
}

function findEntryForTime(timeline, sec) {
  if (!timeline.length || !Number.isFinite(sec)) return null;
  let match = null;
  for (const item of timeline) {
    if (sec >= item.start - 0.08) match = item;
    else break;
  }
  return match || timeline[0];
}

export function useBookAudioPlayer({
  book,
  spreads,
  spreadIndex,
  track,
  playbackRate,
  autoTurnPage,
  onSyncSpread,
}) {
  const audioRef = useRef(null);
  const pendingSeekRef = useRef(null);
  const initialSyncedKeyRef = useRef('');
  const currentTimeRef = useRef(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [activePageNo, setActivePageNo] = useState(null);
  const [notice, setNotice] = useState('');
  const getCurrentTime = useCallback(() => audioRef.current?.currentTime ?? currentTimeRef.current, []);

  const audioRelPath = track === 'anim' ? book?.animAudioPath : book?.dubAudioPath;
  const audioSrc = useMemo(() => mediaUrl(audioRelPath), [audioRelPath]);
  const hasTiming = Boolean(track === 'anim' ? book?.hasAnimTiming : book?.hasDubTiming);
  const currentSpread = spreads[spreadIndex] || [];

  const timeline = useMemo(() => {
    if (!hasTiming) return [];
    const list = [];
    spreads.forEach((pair, sIdx) => {
      for (const slide of pair) {
        const timing = getPageTiming(slide, track);
        if (timing) {
          list.push({
            spreadIndex: sIdx,
            pageNo: slide.pageNo,
            start: timing.start,
            end: timing.end,
          });
        }
      }
    });
    return list;
  }, [spreads, hasTiming, track]);

  const spreadBounds = useMemo(() => {
    if (!hasTiming) return null;
    const timed = timeline.filter((x) => x.spreadIndex === spreadIndex);
    if (!timed.length) return null;
    const first = timed[0];
    const last = timed[timed.length - 1];
    const nextEntry = timeline.find((x) => x.spreadIndex > spreadIndex);
    return {
      start: first.start,
      end: last.end,
      nextStart: nextEntry ? nextEntry.start : null,
      items: timed,
    };
  }, [timeline, hasTiming, spreadIndex]);

  const isCurrentSilent = useMemo(() => {
    const stories = currentSpread.filter((s) => s.kind === 'story');
    return stories.length > 0 && stories.every((s) => s.isSilent);
  }, [currentSpread]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate || 1;
  }, [playbackRate, audioSrc]);

  useEffect(() => {
    const el = audioRef.current;
    pendingSeekRef.current = null;
    initialSyncedKeyRef.current = '';
    if (!el) return;
    el.pause();
    setIsPlaying(false);
    currentTimeRef.current = 0;
    setDuration(0);
    setActivePageNo(null);
    setNotice('');
  }, [audioSrc]);

  const applySeek = useCallback((el, targetSec) => {
    const safeSec = Math.max(0, targetSec);
    if (el.readyState >= 1) {
      const clamped = Number.isFinite(el.duration) && el.duration > 0 ? Math.min(safeSec, el.duration) : safeSec;
      pendingSeekRef.current = null;
      try {
        el.currentTime = clamped;
        currentTimeRef.current = clamped;
      } catch {
        pendingSeekRef.current = safeSec;
      }
    } else {
      pendingSeekRef.current = safeSec;
      currentTimeRef.current = safeSec;
    }
  }, []);

  const handleLoadedMetadata = useCallback((e) => {
    const el = e.currentTarget;
    const dur = el.duration || 0;
    setDuration(dur);
    if (pendingSeekRef.current !== null) {
      const target = dur > 0 ? Math.min(pendingSeekRef.current, dur) : pendingSeekRef.current;
      pendingSeekRef.current = null;
      try {
        el.currentTime = target;
        currentTimeRef.current = target;
      } catch {
        // ignore seek error
      }
    }
  }, []);

  const seekAndPlay = useCallback(
    async (targetSec) => {
      const el = audioRef.current;
      if (!el || !audioSrc) return;
      setNotice('');
      if (typeof targetSec === 'number' && Number.isFinite(targetSec)) {
        applySeek(el, targetSec);
      }
      el.playbackRate = playbackRate || 1;
      try {
        await el.play();
        if (pendingSeekRef.current !== null && el.readyState >= 1) {
          applySeek(el, pendingSeekRef.current);
        }
        setIsPlaying(true);
      } catch (err) {
        setIsPlaying(false);
        if (err?.name === 'NotAllowedError') {
          setNotice('浏览器拦截了自动播放，请再次点击播放按钮开始朗读。');
        } else {
          setNotice('音频加载失败，请稍后重试。');
        }
      }
    },
    [audioSrc, playbackRate, applySeek]
  );

  const pause = useCallback(() => {
    const el = audioRef.current;
    if (el && !el.paused) el.pause();
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !audioSrc) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }
    if (hasTiming && timeline.length > 0) {
      if (!spreadBounds) {
        const target = timeline.find((x) => x.spreadIndex > spreadIndex) || timeline[0];
        onSyncSpread?.(target.spreadIndex);
        setActivePageNo(target.pageNo);
        seekAndPlay(target.start);
        return;
      }
      const t = pendingSeekRef.current ?? el.currentTime;
      const windowEnd = autoTurnPage ? spreadBounds.nextStart : spreadBounds.end;
      const inRange = t >= spreadBounds.start - 0.15 && (windowEnd === null || t < windowEnd - 0.12);
      if (!inRange) setActivePageNo(spreadBounds.items[0]?.pageNo ?? null);
      seekAndPlay(inRange ? undefined : spreadBounds.start);
      return;
    }
    if (isCurrentSilent) {
      setNotice('本页为纯画面无对白页，无需朗读。');
      return;
    }
    const hasStoryInCurrent = currentSpread.some((s) => s.kind === 'story');
    if (!hasStoryInCurrent) {
      const firstStoryIdx = spreads.findIndex((pair) => pair.some((s) => s.kind === 'story' && !s.isSilent));
      if (firstStoryIdx >= 0) onSyncSpread?.(firstStoryIdx);
    }
    seekAndPlay(undefined);
  }, [
    audioSrc,
    isPlaying,
    hasTiming,
    timeline,
    spreadBounds,
    spreadIndex,
    autoTurnPage,
    isCurrentSilent,
    currentSpread,
    spreads,
    onSyncSpread,
    seekAndPlay,
  ]);

  const replayCurrent = useCallback(() => {
    if (hasTiming && spreadBounds) {
      setActivePageNo(spreadBounds.items[0]?.pageNo ?? null);
      seekAndPlay(spreadBounds.start);
      return;
    }
    if (hasTiming && timeline.length > 0) {
      const target = timeline.find((x) => x.spreadIndex > spreadIndex) || timeline[0];
      onSyncSpread?.(target.spreadIndex);
      setActivePageNo(target.pageNo);
      seekAndPlay(target.start);
      return;
    }
    if (isCurrentSilent) {
      setNotice('本页为纯画面无对白页，无需朗读。');
      return;
    }
    seekAndPlay(0);
  }, [hasTiming, spreadBounds, timeline, spreadIndex, isCurrentSilent, onSyncSpread, seekAndPlay]);

  const seekTo = useCallback(
    (sec) => {
      const el = audioRef.current;
      if (!el) return;
      applySeek(el, sec);
      if (hasTiming && timeline.length > 0) {
        const entry = findEntryForTime(timeline, sec);
        if (entry) {
          setActivePageNo(entry.pageNo);
          if (entry.spreadIndex !== spreadIndex) onSyncSpread?.(entry.spreadIndex);
        }
      }
    },
    [applySeek, hasTiming, timeline, spreadIndex, onSyncSpread]
  );

  const getSpreadStartSec = useCallback(
    (targetSpreadIdx) => {
      if (!hasTiming || !timeline.length) return null;
      const exact = timeline.find((x) => x.spreadIndex === targetSpreadIdx);
      if (exact) return { sec: exact.start, pageNo: exact.pageNo, exact: true };
      if (targetSpreadIdx <= 0) return { sec: 0, pageNo: null, exact: false };
      let prev = null;
      for (const item of timeline) {
        if (item.spreadIndex < targetSpreadIdx) prev = item;
        else break;
      }
      if (prev && typeof prev.end === 'number') {
        return { sec: prev.end, pageNo: null, exact: false };
      }
      const next = timeline.find((x) => x.spreadIndex > targetSpreadIdx);
      return { sec: next ? next.start : 0, pageNo: null, exact: false };
    },
    [hasTiming, timeline]
  );

  // Sync initial scrubber position when opening a book directly at a story page or switching track
  useEffect(() => {
    if (!audioSrc || !hasTiming || !timeline.length) return;
    const syncKey = `${book?.id || ''}|${track}`;
    if (initialSyncedKeyRef.current === syncKey) return;
    initialSyncedKeyRef.current = syncKey;
    const target = getSpreadStartSec(spreadIndex);
    const el = audioRef.current;
    if (target && el) {
      applySeek(el, target.sec);
    }
  }, [audioSrc, book?.id, track, hasTiming, timeline.length, spreadIndex, getSpreadStartSec, applySeek]);

  const syncAudioOnManualTurn = useCallback(
    (targetSpreadIdx) => {
      const el = audioRef.current;
      const target = getSpreadStartSec(targetSpreadIdx);
      if (!isPlaying) {
        setActivePageNo(null);
        if (target && el) {
          applySeek(el, target.sec);
        }
        return;
      }
      if (!target) return;
      if (target.exact) {
        setActivePageNo(target.pageNo);
        seekAndPlay(target.sec);
      } else {
        if (el) el.pause();
        setIsPlaying(false);
        setActivePageNo(null);
        if (el) applySeek(el, target.sec);
      }
    },
    [isPlaying, getSpreadStartSec, applySeek, seekAndPlay]
  );

  const handleTimeUpdate = useCallback(() => {
    const el = audioRef.current;
    if (!el || pendingSeekRef.current !== null) return;
    const t = el.currentTime;
    currentTimeRef.current = t;
    if (!hasTiming || !timeline.length) {
      setActivePageNo(null);
      return;
    }
    if (autoTurnPage) {
      const entry = findEntryForTime(timeline, t);
      if (entry) {
        setActivePageNo(entry.pageNo);
        if (isPlaying && entry.spreadIndex !== spreadIndex) {
          onSyncSpread?.(entry.spreadIndex);
        }
      }
      return;
    }
    if (!spreadBounds) {
      setActivePageNo(null);
      return;
    }
    let active = spreadBounds.items[0]?.pageNo ?? null;
    for (const item of spreadBounds.items) {
      if (t >= item.start - 0.08) active = item.pageNo;
    }
    setActivePageNo(active);
    if (isPlaying && spreadBounds.end !== null && t >= spreadBounds.end - 0.08) {
      el.pause();
      setIsPlaying(false);
    }
  }, [hasTiming, timeline, autoTurnPage, isPlaying, spreadIndex, spreadBounds, onSyncSpread]);

  return useMemo(() => ({
    audioRef,
    audioSrc,
    hasTiming,
    isCurrentSilent,
    isPlaying,
    getCurrentTime,
    duration,
    activePageNo,
    notice,
    setDuration,
    setIsPlaying,
    setNotice,
    pause,
    togglePlay,
    replayCurrent,
    seekTo,
    seekAndPlay,
    syncAudioOnManualTurn,
    handleLoadedMetadata,
    handleTimeUpdate,
  }), [
    audioSrc,
    hasTiming,
    isCurrentSilent,
    isPlaying,
    getCurrentTime,
    duration,
    activePageNo,
    notice,
    pause,
    togglePlay,
    replayCurrent,
    seekTo,
    seekAndPlay,
    syncAudioOnManualTurn,
    handleLoadedMetadata,
    handleTimeUpdate,
  ]);
}
