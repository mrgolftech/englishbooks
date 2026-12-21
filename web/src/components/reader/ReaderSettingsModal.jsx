import { useEffect, useRef, useState } from 'react';
import { CloseIcon } from '../Icons';

const RATE_MIN = 0.6;
const RATE_MAX = 1.5;
const RATE_STEP = 0.05;
const QUICK_RATES = [0.75, 0.8, 0.85, 0.9, 1.0, 1.2];

function clampRate(val) {
  const rounded = Math.round(Number(val) * 20) / 20;
  return Math.max(RATE_MIN, Math.min(RATE_MAX, Number.isFinite(rounded) ? rounded : 1.0));
}

function formatRate(val) {
  const n = clampRate(val);
  const fixed = n.toFixed(2).replace(/0$/, '');
  return `${fixed}×`;
}

export default function ReaderSettingsModal({
  open,
  book,
  preferences,
  onUpdate,
  onClose,
}) {
  const [rateDraft, setRateDraft] = useState(() => clampRate(preferences.playbackRate || 1.0));
  const debounceRef = useRef(null);

  useEffect(() => {
    setRateDraft(clampRate(preferences.playbackRate || 1.0));
  }, [preferences.playbackRate, open]);

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  if (!open) return null;

  const commitRate = (nextVal) => {
    const clean = clampRate(nextVal);
    clearTimeout(debounceRef.current);
    setRateDraft(clean);
    onUpdate({ playbackRate: clean });
  };

  const handleSliderChange = (e) => {
    const clean = clampRate(e.target.value);
    setRateDraft(clean);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onUpdate({ playbackRate: clean });
    }, 180);
  };

  return (
    <div className="lookup-backdrop" onClick={onClose} role="presentation">
      <div
        className="lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-label="阅读设置"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lookup-head">
          <h3>阅读设置</h3>
          <button type="button" className="lookup-close-btn" onClick={onClose} aria-label="关闭设置">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="rset-group">
          <span className="rset-label">字幕显示（快捷键 1 / 2 / 3）</span>
          <div className="rset-pills">
            {[
              ['bilingual', '中英双语'],
              ['en', '仅英文'],
              ['off', '隐藏字幕'],
            ].map(([val, text]) => (
              <button
                key={val}
                type="button"
                className={`rset-btn ${preferences.captionMode === val ? 'active' : ''}`}
                onClick={() => onUpdate({ captionMode: val })}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        <div className="rset-group">
          <span className="rset-label">页面版式</span>
          <div className="rset-pills">
            {[
              ['auto', '自动适配'],
              ['single', '单页模式'],
              ['spread', '双页对开'],
            ].map(([val, text]) => (
              <button
                key={val}
                type="button"
                className={`rset-btn ${preferences.layoutMode === val ? 'active' : ''}`}
                onClick={() => onUpdate({ layoutMode: val })}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        <div className="rset-group">
          <div className="rset-row">
            <span className="rset-label">朗读语速</span>
            <span className="rate-badge">{formatRate(rateDraft)}</span>
          </div>
          <div className="rate-slider-wrap">
            <button
              type="button"
              className="rate-step-btn"
              disabled={rateDraft <= RATE_MIN}
              onClick={() => commitRate(rateDraft - RATE_STEP)}
              aria-label="降低语速 0.05 倍"
            >
              −
            </button>
            <input
              type="range"
              className="rate-slider"
              min={RATE_MIN}
              max={RATE_MAX}
              step={RATE_STEP}
              value={rateDraft}
              onChange={handleSliderChange}
              onPointerUp={() => commitRate(rateDraft)}
              onTouchEnd={() => commitRate(rateDraft)}
              aria-label="朗读语速滑块"
            />
            <button
              type="button"
              className="rate-step-btn"
              disabled={rateDraft >= RATE_MAX}
              onClick={() => commitRate(rateDraft + RATE_STEP)}
              aria-label="提高语速 0.05 倍"
            >
              +
            </button>
          </div>
          <div className="rate-scale">
            <span>0.6× 慢速</span>
            <span>1.0× 标准</span>
            <span>1.5× 快速</span>
          </div>
          <div className="rate-quick-grid">
            {QUICK_RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                className={`rset-btn rate-quick-btn ${Math.abs(rateDraft - rate) < 0.001 ? 'active' : ''}`}
                onClick={() => commitRate(rate)}
              >
                {formatRate(rate)}
              </button>
            ))}
          </div>
        </div>

        <div className="rset-row">
          <span className="rset-label">播完本页自动翻页</span>
          <button
            type="button"
            className={`rset-btn ${preferences.autoTurnPage ? 'active' : ''}`}
            onClick={() => onUpdate({ autoTurnPage: !preferences.autoTurnPage })}
          >
            {preferences.autoTurnPage ? '已开启' : '单页停播'}
          </button>
        </div>

        {book?.printedCoverPath && (
          <div className="rset-group">
            <span className="rset-label">Space Patrol 封面样式</span>
            <div className="rset-pills">
              {[
                ['flat', '平铺封面'],
                ['printed', '17:12 印刷封面'],
              ].map(([val, text]) => (
                <button
                  key={val}
                  type="button"
                  className={`rset-btn ${preferences.coverStyle === val ? 'active' : ''}`}
                  onClick={() => onUpdate({ coverStyle: val })}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
