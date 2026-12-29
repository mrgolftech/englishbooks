(() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docEl = document.documentElement;
  const body = document.body;
  const root = document.querySelector('.kids-root, .admin-shell, .login-page') || body;

  const overflowX = Math.max(0, Math.round(docEl.scrollWidth - vw));
  const overflowY = Math.max(0, Math.round(docEl.scrollHeight - vh));

  const OSS_HOSTS = new Set(['res.iiiview.net', 'cdnws.51tyty.com', 'cospc.51tyty.com', 'cdnws.lingshi.com']);
  const imgs = Array.from(document.querySelectorAll('img')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  const brokenImages = imgs
    .filter((img) => img.complete && img.naturalWidth === 0)
    .map((img) => img.getAttribute('src') || '(empty)');
  const pendingImages = imgs.filter((img) => !img.complete).length;
  const unoptimizedCdn = [];
  const lazyVisible = [];
  for (const img of imgs) {
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (src.startsWith('http')) {
      try {
        const h = new URL(src).hostname;
        if (OSS_HOSTS.has(h) && !src.includes('x-oss-process') && !/\.(svg|gif|webp)(\?|$)/i.test(src)) {
          unoptimizedCdn.push(src.slice(0, 90));
        }
      } catch {
        // ignore invalid URL
      }
      if (img.getAttribute('loading') === 'lazy') lazyVisible.push(src.slice(0, 70));
    }
  }

  const resEntries = (performance.getEntriesByType('resource') || []).filter(
    (e) => e.initiatorType === 'img' || /\.(png|jpe?g|webp)(\?|$)/i.test(e.name)
  );
  let totalImgBytes = 0;
  let maxImgBytes = 0;
  let maxImgMs = 0;
  for (const e of resEntries) {
    const b = e.transferSize || e.encodedBodySize || 0;
    totalImgBytes += b;
    if (b > maxImgBytes) maxImgBytes = b;
    if (e.duration > maxImgMs) maxImgMs = e.duration;
  }

  const interactives = Array.from(
    document.querySelectorAll('button, a[href], input, select, [role="button"], [role="tab"]')
  ).filter((el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw;
  });

  const smallTouchTargets = [];
  const clippedControls = [];
  const offscreenControls = [];
  for (const el of interactives) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const label = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28);
    const cls = typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 2).join('.') : '';
    if (r.height < 36 || r.width < 36) smallTouchTargets.push({ label: label || cls, w: Math.round(r.width), h: Math.round(r.height) });
    if (r.right > vw + 2 || r.bottom > vh + 2 || r.left < -2 || r.top < -2) {
      offscreenControls.push({ label: label || cls, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
    }
    if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') {
      clippedControls.push({ label: label || cls, sw: el.scrollWidth, cw: el.clientWidth });
    }
  }

  // 1) Detect unexpected wrapping on short badges / pills / tags / tabs
  const tagSel = '.kids-hero-tag, .kids-hero-level-chip, .kids-lesson-badge, .kids-pane-chip, .kids-book-tile-tag, .kids-pill-btn, .kids-act-btn, .kids-settings-htab, .kids-seg-tab';
  const wrappedTags = [];
  for (const el of document.querySelectorAll(tagSel)) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25 || 16;
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const textH = r.height - padY;
    let lines = 1;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent || !node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = range.getClientRects();
      if (rects.length > lines) lines = rects.length;
    }
    if (lines > 1 || (el.matches('.kids-hero-tag, .kids-hero-level-chip, .kids-lesson-badge, .kids-book-tile-tag') && textH > lh * 1.65)) {
      wrappedTags.push({
        text: (el.textContent || '').trim().slice(0, 20),
        lines,
        h: Math.round(r.height),
        w: Math.round(r.width),
      });
    }
  }

  // 2) Detect silent vertical clipping inside single-screen subpage containers
  const innerOverflow = [];
  const fitSelectors = '.kids-settings-stage, .kids-profile-gallery, .kids-sub-body';
  for (const el of document.querySelectorAll(fitSelectors)) {
    const r = el.getBoundingClientRect();
    if (r.height === 0) continue;
    const clipY = Math.round(el.scrollHeight - el.clientHeight);
    if (clipY > 2) {
      innerOverflow.push({ cls: el.className.split(/\s+/).slice(0, 2).join('.'), clipY, sh: el.scrollHeight, ch: el.clientHeight });
    }
  }

  // 3) Reader fullscreen & hotspot aspect-ratio lock check (F05 / F06)
  let readerGeometry = null;
  const readerImg = document.querySelector('.kids-reader-img');
  const readerBox = document.querySelector('.kids-reader-img-box');
  if (readerImg && readerBox) {
    const br = readerBox.getBoundingClientRect();
    const natAR = readerImg.naturalHeight > 0 ? readerImg.naturalWidth / readerImg.naturalHeight : 0;
    const boxAR = br.height > 0 ? br.width / br.height : 0;
    const arDriftPct = natAR > 0 ? Number((Math.abs(boxAR - natAR) / natAR * 100).toFixed(2)) : 0;
    const flipPositions = Array.from(document.querySelectorAll('.kids-flip-zone')).map((b) => getComputedStyle(b).position);
    const hasHotspots = document.querySelectorAll('.cl-hotspot').length > 0;
    readerGeometry = {
      heightRatio: Number((br.height / vh).toFixed(3)),
      widthRatio: Number((br.width / vw).toFixed(3)),
      fullscreenOk: br.height / vh >= 0.92 || br.width / vw >= 0.95,
      flipsFloating: flipPositions.every((p) => p === 'absolute' || p === 'fixed'),
      hasHotspots,
      arDriftPct,
      hotspotAlignedOk: !hasHotspots || arDriftPct <= 2.0,
    };
  }

  // 4) Unified frosted-glass stage nav, top page indicator, hint minimalism & vinyl tap-highlight check
  const modeGroup = document.querySelector('.kids-mode-group');
  const pageInd = document.querySelector('.kids-page-indicator');
  const hintDrawer = document.querySelector('.kids-hint-drawer');
  const discCol = document.querySelector('.ncm-disc-col');
  const stageTop = document.querySelector('.kids-ex-top');
  const rateBtn = document.querySelector('.ncm-rate-btn');
  const readerShell = document.querySelector('.kids-reader-shell');
  const pageCountAttr = readerShell ? Number(readerShell.getAttribute('data-page-count') || 0) : null;
  const modeTexts = modeGroup ? Array.from(modeGroup.querySelectorAll('.kids-mode-tile')).map((b) => (b.textContent || '').trim()) : [];
  const navConsistency = modeGroup
    ? {
        usesUnifiedGroup: true,
        frostedGlassOk: /blur\(/.test(getComputedStyle(modeGroup).backdropFilter || getComputedStyle(modeGroup).webkitBackdropFilter || ''),
        stageChromeFloating: !stageTop || getComputedStyle(stageTop).position === 'absolute',
        pageIndicatorTopOk: !pageInd || pageInd.getBoundingClientRect().top < vh * 0.22,
        hintHasNoLangBtn: !hintDrawer || !hintDrawer.querySelector('.kids-zh-btn'),
        hasPlaylistBtn: (!discCol && !document.querySelector('.kids-vid-cinema')) || Boolean(document.querySelector('[aria-label="播放列表"]')),
        rateBtnNoOverflow: !rateBtn || rateBtn.scrollWidth <= rateBtn.clientWidth + 1,
        tapHighlightTransparent: !discCol || getComputedStyle(discCol).webkitTapHighlightColor === 'rgba(0, 0, 0, 0)',
        readTabRuleOk: pageCountAttr === null || pageCountAttr > 1 || !modeTexts.includes('阅读'),
        modeTexts,
      }
    : null;

  // 5) Home geometry checks: square top shortcuts & view-all arrow contained inside strip
  const stretchedShortcuts = [];
  for (const el of document.querySelectorAll('.kids-shortcut-ico')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && Math.abs(r.width - r.height) > 1.5) {
      stretchedShortcuts.push({ w: Number(r.width.toFixed(1)), h: Number(r.height.toFixed(1)) });
    }
  }
  const misalignedViewAll = [];
  for (const strip of document.querySelectorAll('.kids-view-all-strip')) {
    const sr = strip.getBoundingClientRect();
    const dot = strip.querySelector('.kids-view-all-dot');
    if (sr.width > 0 && dot) {
      const dr = dot.getBoundingClientRect();
      if (dr.left < sr.left - 1 || dr.right > sr.right + 1 || dr.top < sr.top - 1 || dr.bottom > sr.bottom + 1) {
        misalignedViewAll.push({ strip: [Math.round(sr.left), Math.round(sr.right)], dot: [Math.round(dr.left), Math.round(dr.right)] });
      }
    }
  }
  const homeGeometry =
    document.querySelector('.kids-home')
      ? { stretchedShortcuts, misalignedViewAll, ok: stretchedShortcuts.length === 0 && misalignedViewAll.length === 0 }
      : null;

  // 6) v0.8.1+ checks: uniform object-fit: cover, zero hero/desc cards, zero truncated nav items, zero native exam <audio>, black video bg
  const nonCoverImgs = [];
  for (const img of document.querySelectorAll('.kids-home-card-media img, .kids-book-cover-box img, .kids-lesson-cover-wrap img')) {
    const r = img.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const fit = getComputedStyle(img).objectFit;
    if (fit !== 'cover') nonCoverImgs.push({ alt: (img.getAttribute('alt') || '').slice(0, 20), fit });
  }
  const heroDescCardCount = document.querySelectorAll('.kids-hero-book-card, .kids-hero-desc, .kids-shelf-hero-grid').length;
  const truncatedNavItems = Array.from(document.querySelectorAll('.kids-nav-text'))
    .filter((el) => el.scrollWidth > el.clientWidth + 1)
    .map((el) => (el.textContent || '').trim());
  const examAudioNativeCount = document.querySelectorAll('.cl-exam-html audio, .kids-ex-opt audio').length;
  const fakeLetterCovers = document.querySelectorAll('.kids-lesson-badge-cover').length;
  const vidCinemaEl = document.querySelector('.kids-vid-cinema');
  const videoCinemaBg = vidCinemaEl ? getComputedStyle(vidCinemaEl).backgroundColor : null;
  const videoHasFullscreenBtn = vidCinemaEl ? Boolean(vidCinemaEl.querySelector('[aria-label*="全屏"]')) : false;
  const v081Checks = {
    nonCoverImgs,
    heroDescCardCount,
    truncatedNavItems,
    examAudioNativeCount,
    fakeLetterCovers,
    videoCinemaBgOk: !vidCinemaEl || videoCinemaBg === 'rgb(0, 0, 0)',
    videoHasFullscreenBtn,
    ok:
      nonCoverImgs.length === 0 &&
      heroDescCardCount === 0 &&
      truncatedNavItems.length === 0 &&
      examAudioNativeCount === 0 &&
      fakeLetterCovers === 0 &&
      (!vidCinemaEl || (videoCinemaBg === 'rgb(0, 0, 0)' && !videoHasFullscreenBtn)),
  };

  return {
    path: location.pathname + location.search,
    viewport: { vw, vh },
    overflow: { x: overflowX, y: overflowY },
    innerOverflow,
    wrappedTags,
    homeGeometry,
    navConsistency,
    v081Checks,
    images: {
      visible: imgs.length,
      broken: brokenImages.length,
      pending: pendingImages,
      unoptimizedCdnCount: unoptimizedCdn.length,
      unoptimizedSamples: unoptimizedCdn.slice(0, 4),
      lazyVisibleCount: lazyVisible.length,
      totalImgKB: Math.round(totalImgBytes / 1024),
      maxImgKB: Math.round(maxImgBytes / 1024),
      maxImgMs: Math.round(maxImgMs),
    },
    readerGeometry,
    controls: {
      visibleCount: interactives.length,
      smallTouchCount: smallTouchTargets.length,
      smallTouchSamples: smallTouchTargets.slice(0, 8),
      offscreenCount: offscreenControls.length,
      offscreenSamples: offscreenControls.slice(0, 5),
      clippedCount: clippedControls.length,
      clippedSamples: clippedControls.slice(0, 5),
    },
    rootBg: getComputedStyle(root).backgroundColor,
    title: document.title,
  };
})()
