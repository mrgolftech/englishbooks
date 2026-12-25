import { useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../api/client';
import { CheckCircleIcon, ReplayIcon } from '../Icons';
import { getTypeLabel, gradeQuestion, parseType5Blanks } from './examHelpers';

function SafeExamHtml({ html, className = '' }) {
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
  return <div ref={ref} className={`cl-exam-html ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

function QuestionBody({ q, value, submitted, onChange }) {
  const type = String(q.type || '1');

  if (type === '1' || type === '3' || type === '801') {
    return (
      <div className="cl-exam-opts">
        {(q.options || []).map((opt) => {
          const picked = value === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              disabled={submitted}
              className={`cl-exam-opt ${picked ? 'active' : ''}`}
              onClick={() => onChange(opt.key)}
            >
              <span className="cl-exam-opt-key">{opt.key}</span>
              <div className="cl-exam-opt-val">
                {opt.image?.url && <img src={opt.image.url} alt={opt.key} referrerPolicy="no-referrer" className="cl-exam-opt-img" />}
                {opt.html ? <SafeExamHtml html={opt.html} /> : <span>{opt.text}</span>}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  if (type === '2') {
    const arr = Array.isArray(value) ? value : [];
    const toggle = (k) => {
      onChange(arr.includes(k) ? arr.filter((x) => x !== k) : [...arr, k]);
    };
    return (
      <div className="cl-exam-opts">
        {(q.options || []).map((opt) => (
          <button
            key={opt.key}
            type="button"
            disabled={submitted}
            className={`cl-exam-opt ${arr.includes(opt.key) ? 'active' : ''}`}
            onClick={() => toggle(opt.key)}
          >
            <span className="cl-exam-opt-key">{opt.key}</span>
            <div className="cl-exam-opt-val">
              {opt.html ? <SafeExamHtml html={opt.html} /> : <span>{opt.text}</span>}
            </div>
          </button>
        ))}
      </div>
    );
  }

  if (type === '6' || type === '4') {
    const picked = Array.isArray(value) ? value : [];
    const isSentence = type === '4';
    const items = (q.options || []).map((opt) => ({
      token: isSentence ? opt.text : opt.key,
      label: isSentence ? opt.text : `${opt.key}. ${opt.text}`,
      html: opt.html,
    }));
    const addToken = (tok) => {
      if (!submitted && !picked.includes(tok)) onChange([...picked, tok]);
    };
    const removeAt = (idx) => {
      if (!submitted) onChange(picked.filter((_, i) => i !== idx));
    };
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="cl-exam-order-box">
          {picked.length === 0 ? (
            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>按正确顺序点击下方选项进行排列</span>
          ) : (
            picked.map((tok, idx) => (
              <button key={`${tok}-${idx}`} type="button" className="course-tab-btn active" onClick={() => removeAt(idx)}>
                {idx + 1}. {tok}
              </button>
            ))
          )}
        </div>
        <div className="course-filter-bar">
          {items.map((it, idx) => (
            <button
              key={`${it.token}-${idx}`}
              type="button"
              disabled={submitted || picked.includes(it.token)}
              className="course-tab-btn"
              onClick={() => addToken(it.token)}
            >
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
    const vals = Array.isArray(value) ? value : Array(count).fill('');
    return (
      <div className="course-filter-bar">
        {Array.from({ length: count }).map((_, i) => (
          <label key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            <span>空 {i + 1}</span>
            <input
              type="text"
              disabled={submitted}
              value={vals[i] || ''}
              onChange={(e) => {
                const next = [...vals];
                next[i] = e.target.value;
                onChange(next);
              }}
              style={{
                width: 84,
                minHeight: 36,
                padding: '0 8px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-page)',
              }}
            />
          </label>
        ))}
      </div>
    );
  }

  if ((type === '10' || type === '11') && Array.isArray(q.sonQuestions) && q.sonQuestions.length > 0) {
    const mapVal = value && typeof value === 'object' ? value : {};
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="cl-exam-bank">
          {(q.options || []).map((opt) => (
            <div key={opt.key} className="cl-exam-bank-item">
              <strong>{opt.key}</strong>
              {opt.image?.url ? (
                <img src={opt.image.url} alt={opt.key} referrerPolicy="no-referrer" className="cl-exam-opt-img" />
              ) : (
                <span>{opt.text}</span>
              )}
            </div>
          ))}
        </div>
        {q.sonQuestions.map((sq, idx) => (
          <div key={sq.id} className="cl-exam-son-row">
            <div style={{ flex: 1 }}>
              <SafeExamHtml html={`${idx + 1}. ${sq.titleHtml}`} />
            </div>
            <div className="course-filter-bar">
              {(q.options || []).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={submitted}
                  className={`course-tab-btn ${mapVal[sq.id] === opt.key ? 'active' : ''}`}
                  onClick={() => onChange({ ...mapVal, [sq.id]: opt.key })}
                >
                  {opt.key}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return <div className="course-tip-box">本小题为特殊互动题型，提交后可对照参考答案自查。</div>;
}

export default function CourseExamStage({ lessonId, onExamScored }) {
  const [data, setData] = useState(null);
  const [paperIdx, setPaperIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [wrongOnly, setWrongOnly] = useState(false);
  const [scoreInfo, setScoreInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setAnswers({});
    setSubmitted(false);
    setWrongOnly(false);
    setScoreInfo(null);
    setPaperIdx(0);
    apiFetch(`/api/courses/lessons/${encodeURIComponent(lessonId)}/exam`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err?.message || '加载课后测验失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lessonId]);

  const papers = useMemo(() => {
    if (!data) return [];
    const list = [];
    if (data.primary) list.push({ label: '主测验卷', paper: data.primary });
    (data.extras || []).forEach((ex, i) => list.push({ label: `拓展卷 ${i + 1}`, paper: ex }));
    return list;
  }, [data]);

  const activePaper = papers[paperIdx]?.paper || null;
  const questions = activePaper?.questions || [];

  const gradedMap = useMemo(() => {
    const map = {};
    if (!submitted) return map;
    for (const q of questions) {
      map[q.id] = gradeQuestion(q, answers[q.id]);
    }
    return map;
  }, [submitted, questions, answers]);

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
      const res = await apiFetch(`/api/user/course-exam/${encodeURIComponent(lessonId)}/submit`, {
        method: 'POST',
        body: { correctCount: correct, totalCount: questions.length },
      });
      setScoreInfo({ correct, total: questions.length, score: res.score, bestScore: res.bestScore });
      onExamScored?.(res);
    } catch {
      // keep local score visible
    }
  };

  const resetAll = (onlyWrong = false) => {
    if (onlyWrong) {
      const nextAns = { ...answers };
      for (const q of questions) {
        if (gradedMap[q.id] && !gradedMap[q.id].isCorrect) delete nextAns[q.id];
      }
      setAnswers(nextAns);
      setWrongOnly(true);
    } else {
      setAnswers({});
      setWrongOnly(false);
    }
    setSubmitted(false);
  };

  if (loading) return <div className="cl-stage-card">正在加载课后测验...</div>;
  if (error || !activePaper) return <div className="cl-stage-card">{error || '本课暂无测验题'}</div>;

  const visibleQuestions = wrongOnly ? questions.filter((q) => !gradeQuestion(q, answers[q.id]).isCorrect) : questions;

  return (
    <div className="cl-stage-card">
      <div className="cl-controls">
        <div>
          <strong style={{ fontSize: 16 }}>{activePaper.title || '课后小测验'}</strong>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            共 {questions.length} 题
            {data?.bestScore !== null && data?.bestScore !== undefined ? ` · 历史最高 ${data.bestScore} 分` : ''}
          </div>
        </div>
        {papers.length > 1 && (
          <div className="course-filter-bar">
            {papers.map((p, idx) => (
              <button
                key={p.label}
                type="button"
                className={`course-tab-btn ${paperIdx === idx ? 'active' : ''}`}
                onClick={() => { setPaperIdx(idx); setAnswers({}); setSubmitted(false); setWrongOnly(false); }}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {submitted && scoreInfo && (
        <div className="cl-exam-result">
          <div>
            <strong>本次得分：{scoreInfo.score} 分</strong>（答对 {scoreInfo.correct} / {scoreInfo.total} 题）
          </div>
          <div className="course-filter-bar">
            {scoreInfo.correct < scoreInfo.total && (
              <button type="button" className="btn-primary btn-sm" onClick={() => resetAll(true)}>
                <ReplayIcon size={15} /> 重做错题
              </button>
            )}
            <button type="button" className="btn-secondary btn-sm" onClick={() => resetAll(false)}>
              整卷重练
            </button>
          </div>
        </div>
      )}

      <div className="cl-exam-list">
        {visibleQuestions.map((q) => {
          const g = gradedMap[q.id];
          const cleanTitle = q.type === '5' ? q.titleHtml.replace(/#\[:(.*?):\]#/g, ' ____ ') : q.titleHtml;
          return (
            <article key={q.id} className={`cl-exam-q ${submitted ? (g?.isCorrect ? 'ok' : 'bad') : ''}`}>
              <div className="cl-exam-q-head">
                <span className="course-tag-chip accent">第 {q.index} 题 · {getTypeLabel(q.type)}</span>
                {submitted && g && (
                  <span className={`course-tag-chip ${g.isCorrect ? 'success' : ''}`} style={!g.isCorrect ? { color: 'var(--danger)' } : undefined}>
                    {g.isCorrect ? '回答正确' : `参考答案：${g.expectedLabel}`}
                  </span>
                )}
              </div>
              {q.contentHtml && <div className="course-tip-box"><SafeExamHtml html={q.contentHtml} /></div>}
              {cleanTitle && <SafeExamHtml html={cleanTitle} />}
              {q.image?.url && (
                <img src={q.image.url} alt={`题目 ${q.index}`} referrerPolicy="no-referrer" className="cl-exam-stem-img" />
              )}
              {q.audio?.url && (
                <audio controls preload="none" src={q.audio.url} referrerPolicy="no-referrer" style={{ maxWidth: '100%' }} />
              )}
              <QuestionBody
                q={q}
                value={answers[q.id]}
                submitted={submitted}
                onChange={(val) => setAnswers((prev) => ({ ...prev, [q.id]: val }))}
              />
              {submitted && q.descriptionHtml && (
                <div className="course-tip-box"><strong>解析：</strong><SafeExamHtml html={q.descriptionHtml} /></div>
              )}
            </article>
          );
        })}
      </div>

      {!submitted && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-primary" onClick={handleSubmit}>
            <CheckCircleIcon size={16} /> 交卷并查看成绩
          </button>
        </div>
      )}
    </div>
  );
}
