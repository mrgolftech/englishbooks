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
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activePageNo, setActivePageNo] = useState(null);
  const [notice, setNotice] = useState('');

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
    if (!el) return;
    el.pause();
    setIsPlaying(false);
    setCurrentTime(0);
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
        setCurrentTime(clamped);
      } catch {
        pendingSeekRef.current = safeSec;
      }
    } else {
      pendingSeekRef.current = safeSec;
      setCurrentTime(safeSec);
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
        setCurrentTime(target);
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

  const syncAudioOnManualTurn = useCallback(
    (targetSpreadIdx) => {
      if (!isPlaying) {
        setActivePageNo(null);
        return;
      }
      if (!hasTiming || !timeline.length) return;
      const entry = timeline.find((x) => x.spreadIndex === targetSpreadIdx);
      if (entry) {
        setActivePageNo(entry.pageNo);
        seekAndPlay(entry.start);
      } else {
        const el = audioRef.current;
        if (el) el.pause();
        setIsPlaying(false);
        setActivePageNo(null);
      }
    },
    [isPlaying, hasTiming, timeline, seekAndPlay]
  );

  const handleTimeUpdate = useCallback(() => {
    const el = audioRef.current;
    if (!el || pendingSeekRef.current !== null) return;
    const t = el.currentTime;
    setCurrentTime(t);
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

  return {
    audioRef,
    audioSrc,
    hasTiming,
    isCurrentSilent,
    isPlaying,
    currentTime,
    duration,
    activePageNo,
    notice,
    setDuration,
    setIsPlaying,
    setNotice,
    togglePlay,
    replayCurrent,
    seekTo,
    seekAndPlay,
    syncAudioOnManualTurn,
    handleLoadedMetadata,
    handleTimeUpdate,
  };
}
