import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../api/client';
import { getTypeLabel, gradeQuestion, parseType5Blanks } from '../course/examHelpers';
import { ArrowLeftIcon, ArrowRightIcon, CheckCircleIcon, ReplayIcon, VolumeIcon } from '../Icons';

function SafeHtml({ html }) {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const imgs = root.querySelectorAll('img[data-fallback]');
    const handlers = [];
    imgs.forEach((img) => {
      const fn = () => {
        const fb = img.getAttribute('data-fallback');
        if (fb && img.src !== fb) img.src = fb;
      };
      img.addEventListener('error', fn);
      handlers.push([img, fn]);
    });
    return () => handlers.forEach(([img, fn]) => img.removeEventListener('error', fn));
  }, [html]);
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
  const shortLabel = { read: '阅读', dub: '配音', video: '动画', words: '单词', exam: '练习' };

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
      return (
        <div className="kids-ex-grid">
          {(q.options || []).map((opt) => (
            <button
              key={opt.key}
              type="button"
              disabled={submitted}
              className={`kids-ex-opt ${val === opt.key ? 'active' : ''}`}
              onClick={() => setVal(opt.key)}
            >
              <span className="cl-exam-opt-key">{opt.key}</span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                {opt.image?.url && <img src={opt.image.url} alt={opt.key} referrerPolicy="no-referrer" className="kids-ex-opt-img" />}
                {opt.html ? <SafeHtml html={opt.html} /> : <span>{opt.text}</span>}
              </div>
            </button>
          ))}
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="cl-exam-order-box">
            {picked.length === 0 ? (
              <span style={{ color: 'var(--kids-muted)', fontSize: 12 }}>点击下方按顺序排列</span>
            ) : (
              picked.map((tok, i) => (
                <button key={`${tok}-${i}`} type="button" className="kids-sp-mode-btn active" onClick={() => !submitted && setVal(picked.filter((_, j) => j !== i))}>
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {q.sonQuestions.map((sq, i) => (
            <div key={sq.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
              <SafeHtml html={`${i + 1}. ${sq.titleHtml}`} />
              <div style={{ display: 'flex', gap: 4 }}>
                {(q.options || []).map((o) => (
                  <button key={o.key} type="button" disabled={submitted} className={`kids-sp-mode-btn ${mapVal[sq.id] === o.key ? 'active' : ''}`} onClick={() => setVal({ ...mapVal, [sq.id]: o.key })}>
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

  const answeredCount = questions.filter((q) => {
    const v = answers[q.id];
    if (Array.isArray(v)) return v.some((x) => String(x || '').trim() !== '');
    if (v && typeof v === 'object') return Object.keys(v).length > 0;
    return v !== undefined && v !== '';
  }).length;

  return (
    <div className="kids-root kids-sp-shell">
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <header className="kids-sp-bar">
        <div className="kids-sp-bar-left">
          <Link to={`/courses/${book.mediaId}`} className="kids-back-btn">
            <ArrowLeftIcon size={17} />
            <span>目录</span>
          </Link>
          <span className="kids-sp-title">{lesson.title}</span>
          <div className="kids-sp-modes">
            {availableModes.map((m) => (
              <button key={m.key} type="button" className={`kids-sp-mode-btn ${m.key === 'exam' ? 'active' : ''}`} onClick={() => onSelectMode(m.key)}>
                {shortLabel[m.key] || m.label}
              </button>
            ))}
          </div>
        </div>
        <div className="kids-sp-bar-right">
          {papers.length > 1 && papers.map((p, i) => (
            <button key={p.label} type="button" className={`kids-sp-mode-btn ${paperIdx === i ? 'active' : ''}`} onClick={() => { setPaperIdx(i); setAnswers({}); setSubmitted(false); setWrongOnly(false); setQIdx(0); }}>
              {p.label}
            </button>
          ))}
          {submitted && scoreInfo ? (
            <span className="kids-pill-btn active" style={{ minHeight: 32, padding: '0 12px' }}>
              得分 {scoreInfo.score} 分（{scoreInfo.correct}/{scoreInfo.total}）
            </span>
          ) : (
            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--kids-blue)' }}>
              第 {visibleQuestions.length ? qIdx + 1 : 0} / {visibleQuestions.length} 题
            </span>
          )}
        </div>
      </header>

      {loading ? (
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: 'var(--kids-muted)' }}>正在加载课后测验...</div>
      ) : error || !curQ ? (
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: 'var(--kids-muted)' }}>{error || '本课暂无测验题'}</div>
      ) : (
        <main className="kids-ex-main">
          <section className="kids-ex-stem">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="course-tag-chip accent">第 {curQ.index} 题 · {getTypeLabel(curQ.type)}</span>
              {curQ.audio?.url && (
                <button
                  type="button"
                  className="kids-pill-btn"
                  style={{ minHeight: 32, padding: '0 10px' }}
                  onClick={() => { if (audioRef.current) { audioRef.current.src = curQ.audio.url; audioRef.current.play().catch(() => {}); } }}
                >
                  <VolumeIcon size={15} style={{ color: 'var(--kids-blue)' }} />
                  <span>听题目</span>
                </button>
              )}
            </div>
            {curQ.contentHtml && <SafeHtml html={curQ.contentHtml} />}
            {curQ.titleHtml && (
              <SafeHtml html={curQ.type === '5' ? curQ.titleHtml.replace(/#\[:(.*?):\]#/g, ' ____ ') : curQ.titleHtml} />
            )}
            {curQ.image?.url && <img src={curQ.image.url} alt={`第 ${curQ.index} 题`} referrerPolicy="no-referrer" className="kids-ex-stem-img" />}
            {submitted && gradedCur && (
              <div style={{ fontSize: 13, fontWeight: 700, color: gradedCur.isCorrect ? 'var(--success)' : 'var(--danger)' }}>
                {gradedCur.isCorrect ? '✓ 回答正确！' : `✗ 参考答案：${gradedCur.expectedLabel}`}
              </div>
            )}
          </section>

          <section className="kids-ex-opts-panel">
            {renderOptions(curQ)}
          </section>
        </main>
      )}

      <footer className="kids-ex-foot">
        <button type="button" className="kids-pill-btn" style={{ minHeight: 34 }} disabled={qIdx <= 0} onClick={() => setQIdx((i) => Math.max(0, i - 1))}>
          <ArrowLeftIcon size={15} /> 上一题
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto' }}>
          {visibleQuestions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              className={`kids-wc-dot ${i === qIdx ? 'active' : ''}`}
              style={answers[q.id] && i !== qIdx ? { background: 'var(--success)' } : undefined}
              onClick={() => setQIdx(i)}
              aria-label={`跳到第 ${i + 1} 题`}
            />
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {submitted ? (
            <>
              {scoreInfo && scoreInfo.correct < scoreInfo.total && (
                <button type="button" className="kids-pill-btn active" style={{ minHeight: 34 }} onClick={() => resetExam(true)}>
                  <ReplayIcon size={14} /> 重做错题
                </button>
              )}
              <button type="button" className="kids-pill-btn" style={{ minHeight: 34 }} onClick={() => resetExam(false)}>
                整卷重练
              </button>
            </>
          ) : qIdx < visibleQuestions.length - 1 ? (
            <button type="button" className="kids-pill-btn active" style={{ minHeight: 34 }} onClick={() => setQIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}>
              下一题 <ArrowRightIcon size={15} />
            </button>
          ) : (
            <button type="button" className="kids-pill-btn active" style={{ minHeight: 34 }} onClick={handleSubmit}>
              <CheckCircleIcon size={15} /> 交卷 ({answeredCount}/{questions.length})
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
