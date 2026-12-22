import { CloseIcon } from './Icons';

export default function Modal({ open, title, ariaLabel, onClose, children }) {
  if (!open) return null;
  return (
    <div className="lookup-backdrop" onClick={onClose} role="presentation">
      <div
        className="lookup-modal"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel || title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lookup-head">
          <h3>{title}</h3>
          <button type="button" className="lookup-close-btn" onClick={onClose} aria-label="关闭">
            <CloseIcon size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
