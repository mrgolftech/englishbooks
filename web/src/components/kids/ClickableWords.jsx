import { memo } from 'react';

const WORD_SPLIT_RE = /([A-Za-z]+(?:['’][A-Za-z]+)?)/g;
const WORD_TEST_RE = /^[A-Za-z]+(?:['’][A-Za-z]+)?$/;

const ClickableWords = memo(function ClickableWords({ text, onWordClick, pageNo, contextPatches }) {
  if (!text) return null;
  const pagePatch = contextPatches ? contextPatches[String(pageNo)] || {} : null;

  return text.split(WORD_SPLIT_RE).map((part, idx) => {
    if (!WORD_TEST_RE.test(part)) return <span key={idx}>{part}</span>;
    const clean = part.replace(/^['’]+|['’]+$/g, '');
    return (
      <button
        key={idx}
        type="button"
        className="cl-word-btn"
        onClick={(e) => {
          e.stopPropagation();
          if (pagePatch) {
            onWordClick?.({ word: clean, pageNo: pageNo || 0, contextSentence: text, patch: pagePatch[clean.toLowerCase()] });
          } else {
            onWordClick?.(clean, text);
          }
        }}
      >
        {part}
      </button>
    );
  });
});

export default ClickableWords;
