import { CloseIcon } from '../Icons';

const RATES = [0.75, 0.9, 1.0, 1.15, 1.25];

export default function ReaderSettingsModal({
  open,
  book,
  preferences,
  onUpdate,
  onClose,
}) {
  if (!open) return null;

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
          <span className="rset-label">朗读语速</span>
          <div className="rset-pills">
            {RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                className={`rset-btn ${Number(preferences.playbackRate) === rate ? 'active' : ''}`}
                onClick={() => onUpdate({ playbackRate: rate })}
              >
                {rate}×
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
