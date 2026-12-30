import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import CourseImg from '../CourseImg';
import { ArrowLeftIcon, HeartIcon, VolumeIcon } from '../Icons';
import '../../styles/kids/stages.css';
import '../../styles/kids/exam.css';

function parseKidMeaning(raw) {
  let s = String(raw || '').trim();
  if (!s) return { pos: '', zh: '' };
  s = s
    .replace(/【[^】]*】/g, '')
    .replace(/〈[^〉]*〉/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/([a-zA-Z]{1,4}\.)(?=[^\s])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = s
    .split(/[；;]/)
    .map((p) => p.trim())
    .filter((p) => p && !/双鱼座|星座|化学|物理|数学|医学|法律|宗教|解剖|重要的部分|有趣的部分/.test(p));
  const first = parts[0] || s;
  const posMatch = first.match(/^([a-zA-Z]{1,4}\.)\s*(.*)$/);
  const pos = posMatch ? posMatch[1] : '';
  let zh = posMatch ? posMatch[2].trim() : first;
  const clauses = zh.split(/[，,]/).map((p) => p.trim()).filter(Boolean);
  if (clauses.length > 2) zh = clauses.slice(0, 2).join('，');
  if (zh.length > 14) zh = `${zh.slice(0, 13)}…`;
  return { pos, zh: zh || first.slice(0, 14) };
}

function formatKidMeaning(raw) {
  const { pos, zh } = parseKidMeaning(raw);
  return pos ? `${pos} ${zh}` : zh;
}

function renderHighlightedSample(sample, targetWord) {
  if (!sample || !targetWord) return sample;
  const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(\\b${escaped}\\w*\\b)`, 'gi');
  const parts = String(sample).split(re);
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="kids-quiz-sample-hl">{p}</strong>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];

function pickChoices(target, pool) {
  const correctZh = target.chinese;
  const others = [];
  const seen = new Set([correctZh, formatKidMeaning(correctZh)]);
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  for (const item of shuffled) {
    if (!item?.chinese) continue;
    const short = formatKidMeaning(item.chinese);
    if (seen.has(item.chinese) || seen.has(short)) continue;
    if (String(item.word || '').toLowerCase() === target.word.toLowerCase()) continue;
    seen.add(item.chinese);
    seen.add(short);
    others.push({ raw: item.chinese, label: short });
    if (others.length >= 3) break;
  }
  while (others.length < 3) others.push({ raw: `其他词义 ${others.length + 1}`, label: `其他词义 ${others.length + 1}` });
  return [{ raw: correctZh, label: formatKidMeaning(correctZh) }, ...others].sort(() => Math.random() - 0.5);
}

export default function KidsVocabQuiz({ words = [], distractorPool = [], mediaId, onExit }) {
  const { defaultNotebookId } = useAuth();
  const [queue, setQueue] = useState(() => [...words]);
  const [missed, setMissed] = useState([]);
  const [picked, setPicked] = useState('');
  const [savedSet, setSavedSet] = useState(() => new Set());
  const audioRef = useRef(null);
  const timerRef = useRef(null);

  const current = queue[0] || null;
  const choices = useMemo(
    () => (current ? pickChoices(current, distractorPool) : []),
    [current, distractorPool]
  );

  const playAudio = useCallback((media) => {
    const src = media?.url || media?.fallbackUrl;
    const el = audioRef.current;
    if (!src || !el) return;
    el.src = src;
    el.onerror = () => {
      if (media?.fallbackUrl && el.src !== media.fallbackUrl) {
        el.src = media.fallbackUrl;
        el.play().catch(() => {});
      }
    };
    el.play().catch(() => {});
  }, []);

  useEffect(() => {
    if (current?.audio) playAudio(current.audio);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [current, playAudio]);

  const handleSaveWord = async (w) => {
    if (!defaultNotebookId || !w?.word) return;
    const key = w.word.toLowerCase();
    try {
      await apiFetch(`/api/user/notebooks/${defaultNotebookId}/items`, {
        method: 'POST',
        body: {
          word: key,
          ipa: (w.phonetic || '').replace(/^\[|\]$/g, ''),
          zh: w.chinese,
          courseMediaId: mediaId,
          courseLessonId: w.lessonId || '',
          contextSentence: w.sample || '',
        },
      });
      setSavedSet((prev) => new Set(prev).add(key));
    } catch {
      // ignore error
    }
  };

  const handleChoose = (optRaw) => {
    if (!current || picked) return;
    setPicked(optRaw);
    const isCorrect = optRaw === current.chinese;
    if (!isCorrect) {
      playAudio(current.audio);
      setMissed((prev) => (prev.some((m) => m.word === current.word) ? prev : [...prev, current]));
    }
    timerRef.current = setTimeout(() => {
      setPicked('');
      setQueue((prev) => {
        const [head, ...rest] = prev;
        if (!head) return [];
        return isCorrect ? rest : [...rest, head];
      });
    }, isCorrect ? 550 : 1200);
  };

  if (!current) {
    return (
      <div className="kids-root kids-vocab-page">
        <header className="kids-book-top">
          <button type="button" className="kids-back-btn" onClick={onExit}>
            <ArrowLeftIcon size={18} />
            <span>返回选词</span>
          </button>
          <strong style={{ fontSize: 17 }}>练习完成</strong>
          <span />
        </header>
        <div className="kids-quiz-stage" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: 38 }}>🎉</div>
          <h2 style={{ margin: 0 }}>太棒了！全部 {words.length} 个单词已掌握</h2>
          <p style={{ margin: 0, color: 'var(--kids-muted)', fontSize: 14 }}>
            {missed.length > 0 ? `本轮共攻克 ${missed.length} 个易错词，可一键加入生词本进入 SM-2 复习` : '全部一次答对，继续保持！'}
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            {missed.length > 0 && (
              <button
                type="button"
                className="kids-btn-confirm"
                style={{ padding: '0 22px' }}
                onClick={async () => {
                  for (const m of missed) await handleSaveWord(m);
                }}
              >
                错词一键入生词本 ({missed.length})
              </button>
            )}
            <button type="button" className="kids-btn-cancel" style={{ padding: '0 22px' }} onClick={() => { setQueue([...words]); setMissed([]); }}>
              再练一遍
            </button>
            <button type="button" className="kids-btn-confirm" style={{ padding: '0 22px' }} onClick={onExit}>
              返回选词
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isSaved = savedSet.has(current.word.toLowerCase());
  const hasPic = Boolean(current.picture?.url || current.picture?.fallbackUrl);
  const doneCount = Math.max(0, words.length - queue.length);
  const pct = words.length > 0 ? Math.round((doneCount / words.length) * 100) : 0;

  return (
    <div className="kids-root kids-vocab-page">
      <audio ref={audioRef} preload="none" referrerPolicy="no-referrer" />
      <header className="kids-book-top">
        <div className="kids-book-left-title">
          <button type="button" className="kids-book-back-circle" onClick={onExit} aria-label="返回选词">
            <ArrowLeftIcon size={20} />
          </button>
          <span className="kids-quiz-remain-tag">还剩 {queue.length} 词</span>
        </div>
        <div className="kids-quiz-prog-wrap" aria-label="练习进度">
          <div className="kids-quiz-prog-track">
            <div className="kids-quiz-prog-fill" style={{ width: `${Math.max(pct, 6)}%` }} />
          </div>
          <span className="kids-quiz-prog-num">
            {doneCount}/{words.length}
          </span>
        </div>
        <button
          type="button"
          className={`kids-book-tool-btn ${isSaved ? 'active' : ''}`}
          onClick={() => handleSaveWord(current)}
          aria-label={isSaved ? '已加入生词本' : '收藏当前单词'}
        >
          <HeartIcon size={16} filled={isSaved} style={{ color: isSaved ? '#f43f5e' : '#9c846b' }} />
          <span>{isSaved ? '已收藏' : '收藏词'}</span>
        </button>
      </header>

      <main className="kids-quiz-stage">
        <div className="kids-quiz-card">
          {hasPic && (
            <div className="kids-quiz-pic-frame">
              <CourseImg src={current.picture.url} fallbackSrc={current.picture.fallbackUrl} alt={current.word} className="kids-quiz-pic" />
            </div>
          )}
          <div className="kids-quiz-word-info">
            <div className="kids-quiz-word-row">
              <h1 className="kids-quiz-word">{current.word}</h1>
              {current.phonetic && <span className="kids-quiz-ipa">{current.phonetic}</span>}
              <button
                type="button"
                className="kids-quiz-speak-btn"
                onClick={() => playAudio(current.audio)}
                aria-label="朗读单词"
              >
                <VolumeIcon size={20} />
              </button>
            </div>
            {current.sample && (
              <div className="kids-quiz-sample">
                <span>{renderHighlightedSample(current.sample, current.word)}</span>
                {(current.sampleAudio?.url || current.sampleAudio?.fallbackUrl) && (
                  <button
                    type="button"
                    className="kids-quiz-sample-btn"
                    onClick={() => playAudio(current.sampleAudio)}
                    aria-label="朗读例句"
                  >
                    <VolumeIcon size={15} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="kids-quiz-choices" role="group" aria-label="四选一释义">
          {choices.map((opt, idx) => {
            const isPicked = picked === opt.raw;
            const isCorrect = opt.raw === current.chinese;
            const parsed = parseKidMeaning(opt.raw);
            const cls = picked
              ? isCorrect
                ? 'correct'
                : isPicked
                  ? 'wrong'
                  : ''
              : '';
            return (
              <button
                key={opt.raw}
                type="button"
                title={opt.raw}
                className={`kids-choice-btn tone-${idx % 4} ${cls}`}
                onClick={() => handleChoose(opt.raw)}
              >
                <span className="kids-choice-badge">{CHOICE_LETTERS[idx] || idx + 1}</span>
                <span className="kids-choice-text">
                  {parsed.pos && <span className="kids-choice-pos">{parsed.pos}</span>}
                  <span className="kids-choice-zh">{parsed.zh}</span>
                </span>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
