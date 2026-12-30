export function buildReaderSlides(book, pages = []) {
  if (!book) return [];
  const slides = [];
  const coverImage = book.coverPath;

  if (coverImage) {
    slides.push({
      key: 'cover',
      kind: 'cover',
      pageNo: 0,
      label: '封面',
      imagePath: coverImage,
      textEn: book.title,
      textZh: book.mission && book.mission !== book.seriesTitle ? book.mission : book.seriesTitle,
      isSilent: true,
      vocab: [],
      sentence: null,
    });
  }

  if (book.frontPath) {
    slides.push({
      key: 'front',
      kind: 'front',
      pageNo: 2,
      label: '扉页',
      imagePath: book.frontPath,
      textEn: '',
      textZh: '',
      isSilent: true,
      vocab: [],
      sentence: null,
    });
  }

  for (const pg of pages) {
    slides.push({
      key: `p-${pg.pageNo}`,
      kind: 'story',
      pageNo: pg.pageNo,
      label: `第 ${pg.pageNo} 页`,
      imagePath: pg.imagePath,
      textEn: pg.textEn || '',
      textZh: pg.textZh || '',
      dubStart: pg.dubStart,
      dubEnd: pg.dubEnd,
      animStart: pg.animStart,
      animEnd: pg.animEnd,
      isSilent: Boolean(pg.isSilent),
      vocab: Array.isArray(pg.vocab) ? pg.vocab : [],
      sentence: Array.isArray(pg.sentence) ? pg.sentence : null,
    });
  }

  if (book.backPath) {
    slides.push({
      key: 'back',
      kind: 'back',
      pageNo: 999,
      label: '封底',
      imagePath: book.backPath,
      textEn: '',
      textZh: '',
      isSilent: true,
      vocab: [],
      sentence: null,
    });
  }

  return slides;
}

export function buildSpreads(slides, isSpread) {
  if (!slides.length) return [];
  if (!isSpread) return slides.map((s) => [s]);

  const spreads = [];
  let i = 0;
  while (i < slides.length) {
    const cur = slides[i];
    if (cur.kind === 'cover' || cur.kind === 'back') {
      spreads.push([cur]);
      i += 1;
      continue;
    }
    const next = slides[i + 1];
    if (next && next.kind !== 'back') {
      spreads.push([cur, next]);
      i += 2;
    } else {
      spreads.push([cur]);
      i += 1;
    }
  }
  return spreads;
}

export function findSpreadIndexForPage(spreads, pageNo) {
  if (!pageNo || pageNo <= 0) return 0;
  const idx = spreads.findIndex((pair) => pair.some((s) => s.pageNo === pageNo));
  return idx >= 0 ? idx : 0;
}
