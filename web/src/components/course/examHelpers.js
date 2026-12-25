export function parseType5Blanks(rawTitle = '') {
  const regex = /#\[:(.*?):\]#/g;
  const expected = [];
  let m;
  while ((m = regex.exec(rawTitle)) !== null) {
    expected.push(String(m[1] || '').trim());
  }
  return expected;
}

export function cleanNorm(s) {
  return String(s || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function gradeQuestion(q, userAns) {
  const type = String(q.type || '1');
  const rawExpected = String(q.answer || '').trim();

  if (type === '1' || type === '3' || type === '801') {
    const picked = String(userAns || '').trim().toUpperCase();
    return {
      isCorrect: Boolean(picked) && picked === rawExpected.toUpperCase(),
      expectedLabel: rawExpected,
    };
  }

  if (type === '2') {
    const exp = rawExpected
      .split('^^')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
      .sort();
    const got = (Array.isArray(userAns) ? userAns : [])
      .map((s) => String(s).trim().toUpperCase())
      .filter(Boolean)
      .sort();
    return {
      isCorrect: exp.length > 0 && exp.length === got.length && exp.every((v, i) => v === got[i]),
      expectedLabel: exp.join('、'),
    };
  }

  if (type === '6') {
    const exp = rawExpected
      .split('^^')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const got = (Array.isArray(userAns) ? userAns : []).map((s) => String(s).trim().toUpperCase());
    return {
      isCorrect: exp.length > 0 && exp.length === got.length && exp.every((v, i) => v === got[i]),
      expectedLabel: exp.join(' → '),
    };
  }

  if (type === '4') {
    const gotStr = Array.isArray(userAns) ? userAns.join(' ') : String(userAns || '');
    return {
      isCorrect: cleanNorm(gotStr) === cleanNorm(rawExpected),
      expectedLabel: rawExpected.replace(/\s+/g, ' ').trim(),
    };
  }

  if (type === '5') {
    const exp = parseType5Blanks(q.titleRaw || q.titleHtml);
    const fallbackExp = rawExpected.split(/\s*[;；]\s*/).filter(Boolean);
    const targets = exp.length ? exp : fallbackExp;
    const got = Array.isArray(userAns) ? userAns : [];
    const ok = targets.length > 0 && targets.every((v, i) => cleanNorm(got[i]) === cleanNorm(v));
    return { isCorrect: ok, expectedLabel: targets.join(' / ') };
  }

  if ((type === '10' || type === '11') && Array.isArray(q.sonQuestions) && q.sonQuestions.length > 0) {
    const mapAns = userAns && typeof userAns === 'object' ? userAns : {};
    const ok = q.sonQuestions.every((sq) => {
      const got = cleanNorm(mapAns[sq.id]);
      const exp = cleanNorm(sq.answer);
      if (!got || !exp) return false;
      if (got === exp) return true;
      const matchedOpt = (q.options || []).find((o) => cleanNorm(o.key) === got || cleanNorm(o.text) === got);
      return Boolean(matchedOpt && (cleanNorm(matchedOpt.key) === exp || cleanNorm(matchedOpt.text) === exp));
    });
    const labels = q.sonQuestions.map((sq, i) => `${i + 1}:${sq.answer}`).join('  ');
    return { isCorrect: ok, expectedLabel: labels };
  }

  return { isCorrect: true, expectedLabel: rawExpected || '参考题干作答' };
}

export function getTypeLabel(type) {
  switch (String(type)) {
    case '1': return '单选题';
    case '2': return '多选题';
    case '3': return '判断题';
    case '4': return '连词成句';
    case '5': return '拼读填空';
    case '6': return '排序题';
    case '10': return '选词填空';
    case '11': return '看图匹配';
    case '801': return '阅读理解';
    default: return '互动练习';
  }
}
