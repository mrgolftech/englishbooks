(() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docEl = document.documentElement;
  const body = document.body;
  const root = document.querySelector('.kids-root, .admin-shell, .login-page') || body;

  const overflowX = Math.max(0, Math.round(docEl.scrollWidth - vw));
  const overflowY = Math.max(0, Math.round(docEl.scrollHeight - vh));

  const imgs = Array.from(document.querySelectorAll('img')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  const brokenImages = imgs
    .filter((img) => img.complete && img.naturalWidth === 0)
    .map((img) => img.getAttribute('src') || '(empty)');
  const pendingImages = imgs.filter((img) => !img.complete).length;

  const interactiveSelector = 'button, a[href], input, select, [role="button"], [role="tab"]';
  const interactives = Array.from(document.querySelectorAll(interactiveSelector)).filter((el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.right > 0 && r.top < vh && r.left < vw;
  });

  const smallTouchTargets = [];
  const clippedControls = [];
  const pillButtons = [];
  const offscreenControls = [];

  for (const el of interactives) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const label = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28);
    const cls = typeof el.className === 'string' ? el.className.split(/\s+/).slice(0, 2).join('.') : '';

    if (r.height < 36 || r.width < 36) {
      smallTouchTargets.push({ label: label || cls, w: Math.round(r.width), h: Math.round(r.height) });
    }
    if (r.right > vw + 2 || r.bottom > vh + 2 || r.left < -2 || r.top < -2) {
      offscreenControls.push({
        label: label || cls,
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
      });
    }
    if (el.scrollWidth > el.clientWidth + 4 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') {
      clippedControls.push({ label: label || cls, sw: el.scrollWidth, cw: el.clientWidth });
    }
    const rad = parseFloat(cs.borderTopLeftRadius) || 0;
    const isCircle = Math.abs(r.width - r.height) <= 4 && rad >= r.width * 0.45;
    if (!isCircle && rad >= 20 && r.width > r.height + 10 && !cls.includes('toggle')) {
      pillButtons.push({ label: label || cls, r: Math.round(rad), w: Math.round(r.width), h: Math.round(r.height) });
    }
  }

  const headerEl = document.querySelector('.kids-home-header, .kids-topbar, .kids-shelf-top, .kids-book-header, .admin-header');
  const headerRect = headerEl ? headerEl.getBoundingClientRect() : null;

  return {
    path: location.pathname + location.search,
    viewport: { vw, vh },
    overflow: { x: overflowX, y: overflowY },
    images: { visible: imgs.length, broken: brokenImages.length, pending: pendingImages, brokenList: brokenImages.slice(0, 5) },
    controls: {
      visibleCount: interactives.length,
      smallTouchCount: smallTouchTargets.length,
      smallTouchSamples: smallTouchTargets.slice(0, 8),
      offscreenCount: offscreenControls.length,
      offscreenSamples: offscreenControls.slice(0, 5),
      clippedCount: clippedControls.length,
      clippedSamples: clippedControls.slice(0, 5),
      pillButtonCount: pillButtons.length,
      pillButtonSamples: pillButtons.slice(0, 5),
    },
    headerHeight: headerRect ? Math.round(headerRect.height) : null,
    rootBg: getComputedStyle(root).backgroundColor,
    title: document.title,
  };
})()
