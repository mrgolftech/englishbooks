import { useRef } from 'react';
import { mediaUrl } from '../../api/client';
import { extractSentenceForWord, tokenizeEnglish } from '../../utils/readerModel';
import { ArrowLeftIcon, ArrowRightIcon } from '../Icons';
import './BookStage.css';

function InteractiveText({ text, pageNo, contextPatches, onWordClick }) {
  const cleaned = String(text || '').replace(/\u00ad/g, '');
  const lines = cleaned
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const pagePatches = contextPatches?.[String(pageNo)] || {};

  return (
    <div className="caption-en-lines">
      {lines.map((line, lineIdx) => {
        const tokens = tokenizeEnglish(line);
        return (
          <p key={lineIdx} className="caption-line">
            {tokens.map((tok) => {
              if (!tok.isWord) {
                return <span key={tok.key}>{tok.text}</span>;
              }
              const low = tok.text.toLowerCase();
              const hasPatch = Boolean(pagePatches[low]);
              return (
                <button
                  key={tok.key}
                  type="button"
                  className={`word-token ${hasPatch ? 'has-patch' : ''}`}
                  onClick={() =>
                    onWordClick({
                      word: tok.text,
                      pageNo,
                      contextSentence: extractSentenceForWord(cleaned, tok.text),
                    })
                  }
                >
                  {tok.text}
                </button>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}

export default function BookStage({
  spread,
  canPrev,
  canNext,
  onPrev,
  onNext,
  captionMode,
  activePageNo,
  contextPatches,
  onWordClick,
  isPhoneLandscape,
}) {
  const touchStartX = useRef(null);
  const isPair = spread.length === 2;

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (dx > 50 && canPrev) onPrev();
    else if (dx < -50 && canNext) onNext();
  };

  return (
    <div
      className={`book-stage ${isPair ? 'is-spread' : 'is-single'} ${isPhoneLandscape ? 'phone-landscape' : ''}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <button
        type="button"
        className="stage-nav prev"
        aria-label="上一页"
        disabled={!canPrev}
        onClick={onPrev}
      >
        <ArrowLeftIcon size={22} />
      </button>

      <div className="spread-canvas">
        {spread.map((slide) => {
          const isActive = activePageNo === slide.pageNo;
          const showCaption = captionMode !== 'off' && slide.kind === 'story';
          return (
            <div
              key={slide.key}
              className={`page-pane ${showCaption ? 'has-caption' : ''} ${isActive ? 'is-reading' : ''}`}
            >
              <div className="page-art-wrap">
                <img
                  src={mediaUrl(slide.imagePath)}
                  alt={slide.label}
                  className="page-art-img"
                />
                <span className="page-corner-badge">{slide.label}</span>
              </div>

              {slide.kind === 'cover' && (
                <div className="cover-caption">
                  <h2>{slide.textEn}</h2>
                  {slide.textZh && <p>{slide.textZh}</p>}
                </div>
              )}

              {showCaption && (
                <div className="page-caption-box">
                  {slide.isSilent ? (
                    <div className="silent-hint">本页为纯画面无对白页，可欣赏插图后直接翻页。</div>
                  ) : (
                    <>
                      <InteractiveText
                        text={slide.textEn}
                        pageNo={slide.pageNo}
                        contextPatches={contextPatches}
                        onWordClick={onWordClick}
                      />
                      {captionMode === 'bilingual' && slide.textZh && (
                        <p
                          className={`caption-zh ${/^[“‘「『（《【]/.test(slide.textZh.trim()) ? 'has-leading-punct' : ''}`}
                        >
                          {slide.textZh.trim()}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="stage-nav next"
        aria-label="下一页"
        disabled={!canNext}
        onClick={onNext}
      >
        <ArrowRightIcon size={22} />
      </button>
    </div>
  );
}
