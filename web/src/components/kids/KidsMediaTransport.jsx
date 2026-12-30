import { memo } from 'react';
import {
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from '../Icons';
import '../../styles/kids/vinyl.css';

const RATES = [0.75, 1, 1.15, 1.25];

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const KidsMediaTransport = memo(function KidsMediaTransport({
  curTime,
  duration,
  playing,
  loopOne,
  rate,
  canPrev,
  canNext,
  onSeek,
  onToggleLoop,
  onPrev,
  onTogglePlay,
  onNext,
  onCycleRate,
  onInteract,
  className = 'ncm-foot',
}) {
  const progPct = duration > 0 ? Math.min(100, Math.max(0, (curTime / duration) * 100)) : 0;

  return (
    <footer
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        onInteract?.();
      }}
    >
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
            onInteract?.();
            onSeek?.(Number(e.target.value));
          }}
          aria-label="播放进度"
        />
        <span className="ncm-time right">{fmtTime(duration)}</span>
      </div>
      <div className="ncm-ctrl-row">
        <button
          type="button"
          className={`ncm-icon-btn ncm-loop-btn ${loopOne ? 'active' : ''}`}
          onClick={onToggleLoop}
          aria-label={loopOne ? '单曲循环' : '列表循环'}
          title={loopOne ? '单曲循环' : '列表循环'}
        >
          <RepeatIcon size={18} />
          {loopOne && <span className="ncm-loop-one-dot" aria-hidden="true">1</span>}
        </button>
        <button
          type="button"
          className="ncm-icon-btn"
          disabled={!canPrev}
          onClick={onPrev}
          aria-label="上一集"
        >
          <SkipBackIcon size={19} />
        </button>
        <button
          type="button"
          className="ncm-play-btn"
          onClick={onTogglePlay}
          aria-label={playing ? '暂停' : '播放'}
        >
          {playing ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
        </button>
        <button
          type="button"
          className="ncm-icon-btn"
          disabled={!canNext}
          onClick={onNext}
          aria-label="下一集"
        >
          <SkipForwardIcon size={19} />
        </button>
        <button
          type="button"
          className={`ncm-icon-btn ncm-rate-btn ${rate !== 1 ? 'active' : ''}`}
          onClick={onCycleRate}
          aria-label="切换语速"
        >
          {rate}×
        </button>
      </div>
    </footer>
  );
});

export default KidsMediaTransport;
export { RATES };
