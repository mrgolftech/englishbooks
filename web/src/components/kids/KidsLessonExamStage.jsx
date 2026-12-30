import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../api/client';
import { useStageControls } from '../../hooks/useStageControls';
import { useSwipeNav } from '../../hooks/useSwipeNav';
import { optimizeCdnImg } from '../../lib/cdnImg';
import { gradeQuestion, parseType5Blanks } from '../course/examHelpers';
import { ArrowLeftIcon, ArrowRightIcon, CheckCircleIcon, ReplayIcon, VolumeIcon } from '../Icons';
import { KidsStageIcon } from './KidsStageIcons';
import KidsStageTopBar from './KidsStageTopBar';
import '../../styles/kids/exam.css';

const KID_TYPE_LABEL = {
  '1': '选一选',
  '2': '多选一选',
  '3': '判一判',
  '4': '连词成句',
  '5': '拼一拼',
  '6': '排一排',
  '10': '选词填空',
  '11': '看图匹配',
  '801': '读一读',
};

function stripToSpeech(html) {
  return String(html || '')
    .replace(/#\[:(.*?):\]#/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/_{2,}/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function beautifyQuestionHtml(html, isBlankType) {
  let out = String(html || '');
  if (isBlankType) {
    out = out.replace(/#\[:(.*?):\]#/g, '<span class="kids-ex-blank">?</span>');
  }
  out = out.replace(/_{3,}/g, '<span class="kids-ex-blank">?</span>');
  return out;
}

function SafeHtml({ html, onPlayAudio }) {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const handlers = [];
    root.querySelectorAll('img[data-fallback]').forEach((img) => {
      const fn = () => {
        const fb = img.getAttribute('data-fallback');
        if (fb && img.src !== fb) img.src = fb;
      };
      img.addEventListener('error', fn);
      handlers.push([img, 'error', fn]);
    });
    root.querySelectorAll('.cl-exam-audio-chip').forEach((chip) => {
      const play = (e) => {
        e.stopPropagation();
        onPlayAudio?.(chip.getAttribute('data-audio-src'), chip.getAttribute('data-audio-fallback'));
      };
      const key = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          play(e);
        }
      };
      chip.addEventListener('click', play);
      chip.addEventListener('keydown', key);
      handlers.push([chip, 'click', play], [chip, 'keydown', key]);
    });
    return () => handlers.forEach(([el, ev, fn]) => el.removeEventListener(ev, fn));
  }, [html, onPlayAudio]);
  if (!html) return null;
  return <div ref={ref} className="cl-exam-html" dangerouslySetInnerHTML={{ __html: html }} />;
}

export default function KidsLessonExamStage({
  book,
  lesson,
  availableModes = [],
  onSelectMode,
  onExamScored,
}) {
  const [data, setData] = useState(null);
  const [paperIdx, setPaperIdx] = useState(0);
  const [qIdx, setQIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [wrongOnly, setWrongOnly] = useState(false);
  const [scoreInfo, setScoreInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const audioRef = useRef(null);
  const { controlsVisible, pokeControls, toggleControls } = useStageControls({ autoHide: true, delayMs: 3800 });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setAnswers({});
    setSubmitted(false);
    setWrongOnly(false);
    setScoreInfo(null);
    setPaperIdx(0);
    setQIdx(0);
    apiFetch(`/api/courses/lessons/${encodeURIComponent(lesson.lessonId)}/exam`)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err?.message || '加载课后测验失败'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [lesson.lessonId]);

  const papers = useMemo(() => {
    if (!data) return [];
    const list = [];
    if (data.primary) list.push({ label: '主卷', paper: data.primary });
    (data.extras || []).forEach((ex, i) => list.push({ label: `拓展${i + 1}`, paper: ex }));
    return list;
  }, [data]);

  const questions = useMemo(() => papers[paperIdx]?.paper?.questions || [], [papers, paperIdx]);
  const visibleQuestions = useMemo(
    () => (wrongOnly ? questions.filter((q) => !gradeQuestion(q, answers[q.id]).isCorrect) : questions),
    [wrongOnly, questions, answers]
  );

  const curQ = visibleQuestions[Math.min(qIdx, Math.max(0, visibleQuestions.length - 1))] || null;
  const gradedCur = submitted && curQ ? gradeQuestion(curQ, answers[curQ.id]) : null;
  const goPrevQ = useCallback(() => {
    if (qIdx <= 0) return;
    pokeControls();
    setQIdx((i) => Math.max(0, i - 1));
  }, [qIdx, pokeControls]);
  const goNextQ = useCallback(() => {
    if (qIdx >= visibleQuestions.length - 1) return;
    pokeControls();
    setQIdx((i) => Math.min(visibleQuestions.length - 1, i + 1));
  }, [qIdx, visibleQuestions.length, pokeControls]);
  const swipeHandlers = useSwipeNav({ onPrev: goPrevQ, onNext: goNextQ });

  const playAudioUrl = useCallback((url, fallbackUrl) => {
    const el = audioRef.current;
    if (!el || (!url && !fallbackUrl)) return;
    el.src = url || fallbackUrl;
    el.onerror = () => {
      if (fallbackUrl && el.src !== fallbackUrl) {
        el.src = fallbackUrl;
        el.play().catch(() => {});
      }
    };
    el.play().catch(() => {});
  }, []);

  const playQuestionAudio = useCallback((q) => {
    if (!q) return;
    if (q.audio?.url || q.audio?.fallbackUrl) {
      playAudioUrl(q.audio.url, q.audio.fallbackUrl);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const text = stripToSpeech(`${q.titleRaw || q.titleHtml || ''} ${q.contentHtml || ''}`);
      if (!text) return;
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = /[a-zA-Z]/.test(text) ? 'en-US' : 'zh-CN';
        utt.rate = 0.88;
        window.speechSynthesis.speak(utt);
      } catch {
        // ignore speech synthesis errors
      }
    }
  }, []);

  const speakOption = useCallback((text) => {
    const clean = stripToSpeech(text);
    if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(clean);
      utt.lang = /[a-zA-Z]/.test(clean) ? 'en-US' : 'zh-CN';
      utt.rate = 0.88;
      window.speechSynthesis.speak(utt);
    } catch {
      // ignore
    }
  }, []);

  const handleSubmit = async () => {
    if (!questions.length) return;
    let correct = 0;
    for (const q of questions) {
      if (gradeQuestion(q, answers[q.id]).isCorrect) correct += 1;
    }
    const localScore = Math.round((correct / questions.length) * 100);
    setSubmitted(true);
    setScoreInfo({ correct, total: questions.length, score: localScore });
    try {
      const res = await apiFetch(`/api/user/course-exam/${encodeURIComponent(lesson.lessonId)}/submit`, {
        method: 'POST',
        body: { correctCount: correct, totalCount: questions.length },
      });
      setScoreInfo({ correct, total: questions.length, score: res.score, bestScore: res.bestScore });
      onExamScored?.(res);
    } catch {
      // keep local score
    }
  };

  const resetExam = (onlyWrong = false) => {
    if (onlyWrong) {
      const next = { ...answers };
      for (const q of questions) {
        if (!gradeQuestion(q, answers[q.id]).isCorrect) delete next[q.id];
      }
      setAnswers(next);
      setWrongOnly(true);
    } else {
      setAnswers({});
      setWrongOnly(false);
    }
    setSubmitted(false);
    setQIdx(0);
  };

  const renderOptions = (q) => {
    const type = String(q.type || '1');
    const val = answers[q.id];
    const setVal = (v) => setAnswers((prev) => ({ ...prev, [q.id]: v }));

    if (type === '1' || type === '3' || type === '801') {
      const opts = q.options || [];
      return (
        <div className={`kids-ex-grid count-${opts.length}`}>
          {opts.map((opt, oIdx) => {
            const hasRealAudio = Boolean(opt.audio?.url || opt.audio?.fallbackUrl);
            const hasSpeech = hasRealAudio || Boolean(stripToSpeech(opt.html || opt.text));
            return (
              <div
                key={opt.key}
                role="button"
                tabIndex={submitted ? -1 : 0}
                aria-disabled={submitted}
                className={`kids-ex-opt tone-${oIdx % 4} ${val === opt.key ? 'active' : ''}`}
                onClick={() => !submitted && setVal(opt.key)}
                onKeyDown={(e) => {
                  if (!submitted && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setVal(opt.key);
                  }
                }}
              >
                <span className="kids-ex-opt-badge">{opt.key}</span>
                <div className="kids-ex-opt-content">
                  {opt.image?.url && <img src={optimizeCdnImg(opt.image.url, 480, 82)} alt={opt.key} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="kids-ex-opt-img" />}
                  {opt.html ? <SafeHtml html={opt.html} onPlayAudio={playAudioUrl} /> : opt.text ? <span>{opt.text}</span> : null}
                </div>
                {hasSpeech && (
                  <button
                    type="button"
                    className="kids-ex-opt-speak"
                    aria-label={`朗读选项 ${opt.key}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (hasRealAudio) playAudioUrl(opt.audio.url, opt.audio.fallbackUrl);
                      else speakOption(opt.html || opt.text);
                    }}
                  >
                    <VolumeIcon size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    if (type === '2') {
      const arr = Array.isArray(val) ? val : [];
      return (
        <div className="kids-ex-grid">
          {(q.options || []).map((opt) => (
            <button
              key={opt.key}
              type="button"
              disabled={submitted}
              className={`kids-ex-opt ${arr.includes(opt.key) ? 'active' : ''}`}
              onClick={() => setVal(arr.includes(opt.key) ? arr.filter((x) => x !== opt.key) : [...arr, opt.key])}
            >
              <span className="cl-exam-opt-key">{opt.key}</span>
              <div>{opt.html ? <SafeHtml html={opt.html} /> : <span>{opt.text}</span>}</div>
            </button>
          ))}
        </div>
      );
    }

    if (type === '6' || type === '4') {
      const picked = Array.isArray(val) ? val : [];
      const isSentence = type === '4';
      const items = (q.options || []).map((o) => ({ token: isSentence ? o.text : o.key, label: isSentence ? o.text : `${o.key}. ${o.text}` }));
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-no-swipe="true">
          <div className="cl-exam-order-box">
            {picked.length === 0 ? (
              <span style={{ color: 'var(--kids-muted)', fontSize: 12 }}>点击下方按顺序排列</span>
            ) : (
              picked.map((tok, i) => (
                <button key={`${tok}-${i}`} type="button" className="kids-unit-pill active" onClick={() => !submitted && setVal(picked.filter((_, j) => j !== i))}>
                  {i + 1}. {tok}
                </button>
              ))
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {items.map((it, i) => (
              <button key={`${it.token}-${i}`} type="button" disabled={submitted || picked.includes(it.token)} className="kids-pill-btn" style={{ minHeight: 34, padding: '0 10px' }} onClick={() => !submitted && setVal([...picked, it.token])}>
                {it.label}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (type === '5') {
      const blanks = parseType5Blanks(q.titleRaw || q.titleHtml);
      const count = Math.max(1, blanks.length || String(q.answer || '').split(/[;；]/).filter(Boolean).length);
      const vals = Array.isArray(val) ? val : Array(count).fill('');
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {Array.from({ length: count }).map((_, i) => (
            <input
              key={i}
              type="text"
              disabled={submitted}
              placeholder={`填空 ${i + 1}`}
              value={vals[i] || ''}
              onChange={(e) => { const next = [...vals]; next[i] = e.target.value; setVal(next); }}
              className="kids-search-input"
              style={{ maxWidth: 150, minHeight: 38 }}
            />
          ))}
        </div>
      );
    }

    if ((type === '10' || type === '11') && Array.isArray(q.sonQuestions)) {
      const mapVal = val && typeof val === 'object' ? val : {};
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} data-no-swipe="true">
          {q.sonQuestions.map((sq, i) => (
            <div key={sq.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
              <SafeHtml html={`${i + 1}. ${sq.titleHtml}`} />
              <div style={{ display: 'flex', gap: 4 }}>
                {(q.options || []).map((o) => (
                  <button key={o.key} type="button" disabled={submitted} className={`kids-unit-pill ${mapVal[sq.id] === o.key ? 'active' : ''}`} onClick={() => setVal({ ...mapVal, [sq.id]: o.key })}>
                    {o.key}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }

    return <div style={{ fontSize: 13, color: 'var(--kids-muted)' }}>本小题为拓展题型，交卷后可查看参考答案。</div>;
  };

  const isQuestionAnswered = (q) => {
    if (!q) return false;
    const v = answers[q.id];
    if (Array.isArray(v)) return v.some((x) => String(x || '').trim() !== '');
    if (v && typeof v === 'object') return Object.keys(v).length > 0;
    return v !== undefined && v !== '';
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const currentAnswered = isQuestionAnswered(curQ);

  return (
    <div
      className={`kids-root kids-sp-shell kids-ex-shell ${controlsVisible ? '' : 'controls-hidden'}`}
      onClick={toggleControls}
      {...swipeHandlers}
    >
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <KidsStageTopBar
        backTo={`/courses/${book.mediaId}`}
        availableModes={availableModes}
        activeMode="exam"
        onSelectMode={onSelectMode}
        onInteract={pokeControls}
        right={
          <>
            {papers.length > 1 && papers.map((p, i) => (
              <button key={p.label} type="button" className={`kids-float-tile ${paperIdx === i ? 'active' : ''}`} onClick={() => { setPaperIdx(i); setAnswers({}); setSubmitted(false); setWrongOnly(false); setQIdx(0); }}>
                <span>{p.label}</span>
              </button>
            ))}
            {submitted && scoreInfo ? (
              <span className="kids-ex-score-pill">
                ★ {scoreInfo.score} 分（{scoreInfo.correct}/{scoreInfo.total}）
              </span>
            ) : (
              <span className="kids-ex-prog-pill">
                闯关 {visibleQuestions.length ? qIdx + 1 : 0} / {visibleQuestions.length}
              </span>
            )}
          </>
        }
      />

      {loading ? (
        <div className="kids-loading-inline">
          <span className="lr-spinner" aria-hidden="true" />
          <span>正在准备闯关小游戏…</span>
        </div>
      ) : error || !curQ ? (
        <div className="kids-loading-inline">{error || '本课暂无测验题'}</div>
      ) : (
        <main className="kids-ex-main">
          <section className="kids-ex-stem">
            <div className="kids-ex-stem-head">
              <span className="kids-ex-quest-tag">★ 第 {curQ.index} 关 · {KID_TYPE_LABEL[String(curQ.type)] || '玩一玩'}</span>
              <button
                type="button"
                className="kids-ex-speak-btn"
                onClick={() => playQuestionAudio(curQ)}
                aria-label="听题目朗读"
              >
                <VolumeIcon size={18} />
                <span>听题目</span>
              </button>
            </div>
            <div className="kids-ex-stem-body">
              <div className="kids-ex-stem-stage">
                {curQ.contentHtml && <SafeHtml html={beautifyQuestionHtml(curQ.contentHtml, false)} onPlayAudio={playAudioUrl} />}
                {curQ.titleHtml && (
                  <SafeHtml html={beautifyQuestionHtml(curQ.titleHtml, String(curQ.type) === '5')} onPlayAudio={playAudioUrl} />
                )}
                {curQ.image?.url && (
                  <div className="kids-ex-img-frame">
                    <img src={optimizeCdnImg(curQ.image.url, 720, 84)} alt={`第 ${curQ.index} 题`} decoding="async" referrerPolicy="no-referrer" className="kids-ex-stem-img" />
                  </div>
                )}
              </div>
            </div>
            {submitted && gradedCur && (
              <div className={`kids-ex-feedback ${gradedCur.isCorrect ? 'ok' : 'err'}`}>
                {gradedCur.isCorrect ? '🎉 太棒了，答对啦！' : `💡 正确答案是：${gradedCur.expectedLabel}`}
              </div>
            )}
          </section>

          <section className="kids-ex-opts-panel">
            <div className="kids-ex-opts-hint">
              <KidsStageIcon kind="tap" size={16} />
              <span>轻点卡片，选出正确答案</span>
            </div>
            {renderOptions(curQ)}
          </section>
        </main>
      )}

      <footer className="kids-ex-foot" onClick={(e) => { e.stopPropagation(); pokeControls(); }}>
        <button type="button" className="kids-ex-nav-btn" disabled={qIdx <= 0} onClick={() => setQIdx((i) => Math.max(0, i - 1))}>
          <ArrowLeftIcon size={16} />
          <span>上一题</span>
        </button>

        <div className="kids-ex-dots">
          {visibleQuestions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              className={`kids-wc-dot ${i === qIdx ? 'active' : isQuestionAnswered(q) ? 'done' : ''}`}
              onClick={() => setQIdx(i)}
              aria-label={`跳到第 ${i + 1} 题`}
            />
          ))}
        </div>

        <div className="kids-ex-foot-right">
          {submitted ? (
            <>
              {scoreInfo && scoreInfo.correct < scoreInfo.total && (
                <button type="button" className="kids-ex-nav-btn primary" onClick={() => resetExam(true)}>
                  <ReplayIcon size={15} />
                  <span>重做错题</span>
                </button>
              )}
              <button type="button" className="kids-ex-nav-btn" onClick={() => resetExam(false)}>
                <span>再玩一遍</span>
              </button>
            </>
          ) : qIdx < visibleQuestions.length - 1 ? (
            <button
              type="button"
              className={`kids-ex-nav-btn ${currentAnswered ? 'primary' : ''}`}
              onClick={() => setQIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
            >
              <span>下一题</span>
              <ArrowRightIcon size={16} />
            </button>
          ) : (
            <button
              type="button"
              className={`kids-ex-nav-btn ${answeredCount > 0 ? 'primary' : ''}`}
              onClick={handleSubmit}
            >
              <CheckCircleIcon size={16} />
              <span>提交 ({answeredCount}/{questions.length})</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
