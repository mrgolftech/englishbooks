import { CloseIcon } from '../Icons';
import { RATES } from './KidsMediaTransport';

const SLEEP_OPTIONS = [0, 10, 20, 30, 60];

export default function KidsVideoSettingsModal({
  open,
  rate,
  loopOne,
  sleepMins,
  captionMode,
  hasCaptions,
  isFullscreen,
  onChangeRate,
  onToggleLoop,
  onChangeSleep,
  onChangeCaption,
  onToggleFullscreen,
  onClose,
}) {
  if (!open) return null;

  return (
    <div className="kids-modal-mask" onClick={onClose}>
      <div className="kids-settings-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="播放设置">
        <div className="kids-modal-head">
          <span>播放设置</span>
          <button type="button" className="kids-modal-close" onClick={onClose} aria-label="关闭设置">
            <CloseIcon size={18} />
          </button>
        </div>

        <div className="kids-set-row">
          <span className="kids-set-label">播放语速</span>
          <div className="kids-font-pills" style={{ flexWrap: 'wrap' }}>
            {RATES.map((r) => (
              <button key={r} type="button" className={`kids-font-pill ${rate === r ? 'active' : ''}`} onClick={() => onChangeRate(r)}>
                {r}×
              </button>
            ))}
          </div>
        </div>

        {hasCaptions && (
          <div className="kids-set-row">
            <span className="kids-set-label">字幕显示</span>
            <div className="kids-font-pills">
              {[
                ['bilingual', '双语'],
                ['en', '仅英文'],
                ['off', '关闭'],
              ].map(([val, lbl]) => (
                <button key={val} type="button" className={`kids-font-pill ${captionMode === val ? 'active' : ''}`} onClick={() => onChangeCaption(val)}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="kids-set-row">
          <span className="kids-set-label">定时关闭</span>
          <div className="kids-font-pills" style={{ flexWrap: 'wrap' }}>
            {SLEEP_OPTIONS.map((m) => (
              <button key={m} type="button" className={`kids-font-pill ${sleepMins === m ? 'active' : ''}`} onClick={() => onChangeSleep(m)}>
                {m === 0 ? '关闭' : `${m}分`}
              </button>
            ))}
          </div>
        </div>

        <div className="kids-set-split-row">
          <div className="kids-set-inline">
            <span className="kids-set-label">单集循环</span>
            <button type="button" className={`kids-switch ${loopOne ? 'on' : ''}`} onClick={onToggleLoop} aria-label="切换单集循环" />
          </div>
          <div className="kids-set-inline">
            <span className="kids-set-label">全屏播放</span>
            <button type="button" className={`kids-switch ${isFullscreen ? 'on' : ''}`} onClick={onToggleFullscreen} aria-label="切换全屏播放" />
          </div>
        </div>
      </div>
    </div>
  );
}
