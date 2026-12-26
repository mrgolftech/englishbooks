import { useEffect, useState } from 'react';
import { registerNativeBackHandler } from '../../lib/native';

const DEFAULT_MODES = [
  { key: 'point', label: '课文点读', hint: '显示热区点击听读', bg: 'linear-gradient(135deg,#fff3e6,#ffedd5)' },
  { key: 'follow', label: '绘本跟读', hint: '读完暂停弹出录音', bg: 'linear-gradient(135deg,#e0f2fe,#ede9fe)' },
  { key: 'sentence', label: '逐句连读', hint: '自动翻页展开字幕', bg: 'linear-gradient(135deg,#ecfdf5,#fef3c7)' },
];

const RATES = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
const FONTS = [
  { key: 'sm', label: '小' },
  { key: 'md', label: '中' },
  { key: 'lg', label: '大' },
];

export default function KidsReaderSettingsModal({ open, initialValues, modeOptions = DEFAULT_MODES, onClose, onConfirm }) {
  const [draft, setDraft] = useState(initialValues);

  useEffect(() => {
    if (open) setDraft(initialValues);
  }, [open, initialValues]);

  useEffect(() => {
    if (!open) return undefined;
    return registerNativeBackHandler(() => {
      onClose();
      return true;
    });
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="kids-modal-mask" role="dialog" aria-modal="true" aria-label="点读设置" onClick={onClose}>
      <div className="kids-settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="kids-modal-head" style={{ fontSize: 15 }}>阅读设置</div>

        <div>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 5 }}>阅读模式：</div>
          <div className="kids-mode-cards">
            {modeOptions.map((m) => {
              const active = draft.readMode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  className={`kids-mode-card ${active ? 'active' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, readMode: m.key }))}
                >
                  {active && <span className="kids-mode-check">✓</span>}
                  <div className="kids-mode-thumb" style={{ background: m.bg }}>
                    <span>{m.hint}</span>
                  </div>
                  <div className="kids-mode-card-lbl">{m.label}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="kids-set-row">
          <span className="kids-set-label">播放倍速：</span>
          <div className="kids-rate-track" role="radiogroup" aria-label="播放倍速">
            {RATES.map((r) => {
              const nearest = RATES.reduce((best, cur) =>
                Math.abs(cur - (draft.rate || 1)) < Math.abs(best - (draft.rate || 1)) ? cur : best
              );
              return (
                <button
                  key={r}
                  type="button"
                  className={`kids-rate-step ${nearest === r ? 'active' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, rate: r }))}
                >
                  <span className="kids-rate-dot" />
                  <span>{r}x</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="kids-set-split-row">
          <div className="kids-set-inline">
            <span className="kids-set-label" style={{ flexBasis: 'auto' }}>字体调整：</span>
            <div className="kids-font-pills">
              {FONTS.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={`kids-font-pill ${draft.fontSize === f.key ? 'active' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, fontSize: f.key }))}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="kids-set-inline">
            <span className="kids-set-label" style={{ flexBasis: 'auto' }}>中文翻译：</span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.showZh}
              aria-label="中文翻译"
              className={`kids-switch ${draft.showZh ? 'on' : ''}`}
              onClick={() => setDraft((d) => ({ ...d, showZh: !d.showZh }))}
            />
          </div>
        </div>

        <div className="kids-modal-btns">
          <button type="button" className="kids-btn-cancel" onClick={onClose}>取消</button>
          <button
            type="button"
            className="kids-btn-confirm"
            onClick={() => {
              onConfirm(draft);
              onClose();
            }}
          >
            确定
          </button>
        </div>
      </div>
    </div>
  );
}
