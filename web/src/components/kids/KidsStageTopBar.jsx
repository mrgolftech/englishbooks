import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon } from '../Icons';
import { KidsStageIcon } from './KidsStageIcons';
import '../../styles/kids/reader.css';

/**
 * Unified frosted-glass floating top bar shared across Read / Words / Exam / Audio / Video / Dubbing stages.
 */
const KidsStageTopBar = memo(function KidsStageTopBar({
  backTo,
  backLabel = '返回课程目录',
  availableModes = [],
  activeMode,
  onSelectMode,
  extraLeft = null,
  right = null,
  className = 'kids-ex-top',
  onInteract,
}) {
  return (
    <header
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        onInteract?.();
      }}
    >
      <div className="kids-sp-bar-left">
        <Link to={backTo} className="kids-float-circle" aria-label={backLabel}>
          <ArrowLeftIcon size={22} />
        </Link>
        {availableModes.length > 0 && (
          <div className="kids-mode-group" role="tablist" aria-label="学习模式">
            {availableModes.map((m) => {
              const isAct = m.key === activeMode;
              return (
                <button
                  key={m.key}
                  type="button"
                  role="tab"
                  aria-selected={isAct}
                  className={`kids-mode-tile ${isAct ? 'active' : ''}`}
                  onClick={() => onSelectMode?.(m.key)}
                >
                  <KidsStageIcon kind={m.iconKind || m.key} size={18} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        )}
        {extraLeft}
      </div>
      {right ? <div className="kids-sp-bar-right">{right}</div> : null}
    </header>
  );
});

export default KidsStageTopBar;
