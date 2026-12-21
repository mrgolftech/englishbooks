import { CloseIcon } from '../Icons';
import './StudyPanel.css';

export default function StudyPanel({ book, spread, open, docked, onClose, onWordClick }) {
  if (!open) return null;

  const storySlides = spread.filter((s) => s.kind === 'story');

  const content = (
    <aside className={`study-panel ${docked ? 'is-docked' : 'is-drawer'}`} aria-label="词句精讲">
      <div className="study-head">
        <h3>词句精讲</h3>
        <button type="button" className="study-close" onClick={onClose} aria-label="关闭精讲">
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="study-content">
        {!book?.hasLearning ? (
          <div className="study-fallback">
            <strong>本册暂未补充词句精讲</strong>
            <p>
              《{book?.title}》当前提供完整高清插图、双音轨朗读与离线词典；您可以直接点击绘本正文中的任意英文单词查音标、听美音并加入生词本。
            </p>
          </div>
        ) : storySlides.length === 0 ? (
          <div className="study-fallback">当前为封面或扉页，翻到正文页即可查看逐页中文精译、重点词汇与句型解析。</div>
        ) : (
          storySlides.map((slide) => (
            <div key={slide.key} className="study-page-block">
              <div className="study-page-label">{slide.label}</div>

              {slide.isSilent ? (
                <p className="study-muted">本页为纯画面无对白页。</p>
              ) : (
                <>
                  {slide.textZh && (
                    <div className="study-section">
                      <h4>中文精译</h4>
                      <p>{slide.textZh}</p>
                    </div>
                  )}

                  {slide.vocab?.length > 0 && (
                    <div className="study-section">
                      <h4>重点词汇</h4>
                      <ul className="study-vocab-list">
                        {slide.vocab.map(([word, meaning], idx) => (
                          <li key={idx}>
                            <button
                              type="button"
                              className="vocab-chip"
                              onClick={() =>
                                onWordClick({
                                  word: word.split(/\s+/)[0],
                                  pageNo: slide.pageNo,
                                  contextSentence: slide.textEn,
                                })
                              }
                            >
                              {word}
                            </button>
                            <span>{meaning}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {slide.sentence && (slide.sentence[0] || slide.sentence[1]) && (
                    <div className="study-section">
                      <h4>句型解析</h4>
                      <div className="study-sentence">
                        <strong>{slide.sentence[0]}</strong>
                        <p>{slide.sentence[1]}</p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );

  if (docked) return content;

  return (
    <div className="study-backdrop" onClick={onClose} role="presentation">
      <div onClick={(e) => e.stopPropagation()} className="study-drawer-wrap">
        {content}
      </div>
    </div>
  );
}
