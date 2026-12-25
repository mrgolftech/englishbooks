const KEY = 'lr_kids_reader_prefs';

const DEFAULT_PREFS = {
  readMode: 'point', // 'point' | 'follow' | 'sentence'
  fontSize: 'md', // 'sm' | 'md' | 'lg'
  showZh: true,
  rate: 1.0,
};

export function loadKidsReaderPrefs(fallbackRate = 1.0, fallbackShowZh = true) {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        readMode: ['point', 'follow', 'sentence'].includes(parsed.readMode) ? parsed.readMode : 'point',
        fontSize: ['sm', 'md', 'lg'].includes(parsed.fontSize) ? parsed.fontSize : 'md',
        showZh: typeof parsed.showZh === 'boolean' ? parsed.showZh : fallbackShowZh,
        rate: typeof parsed.rate === 'number' && parsed.rate >= 0.5 && parsed.rate <= 2 ? parsed.rate : fallbackRate,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_PREFS, rate: fallbackRate, showZh: fallbackShowZh };
}

export function saveKidsReaderPrefs(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}
