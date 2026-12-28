import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webSrc = path.join(root, 'web', 'src');
const violations = [];

function walk(dir, extFilter) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, extFilter));
    else if (extFilter.test(entry.name)) out.push(full);
  }
  return out;
}

function report(file, line, rule, message) {
  const rel = path.relative(root, file).replace(/\\/g, '/');
  violations.push({ rel, line, rule, message });
}

function checkCssFile(file) {
  const rel = path.relative(root, file).replace(/\\/g, '/');
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  const isAdmin = rel.endsWith('styles/admin.css');

  let braceDiff = 0;
  let inHoverMedia = false;
  let hoverDepth = 0;
  let inComment = false;

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    let line = raw;
    if (inComment) {
      const endIdx = line.indexOf('*/');
      if (endIdx === -1) return;
      line = line.slice(endIdx + 2);
      inComment = false;
    }
    line = line.replace(/\/\*.*?\*\//g, '');
    const startC = line.indexOf('/*');
    if (startC !== -1) {
      line = line.slice(0, startC);
      inComment = true;
    }

    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    braceDiff += opens - closes;

    if (!isAdmin) {
      if (/@media[^{]*hover\s*:\s*hover/.test(line)) {
        inHoverMedia = true;
        hoverDepth = opens - closes;
      } else if (inHoverMedia) {
        hoverDepth += opens - closes;
        if (hoverDepth <= 0) inHoverMedia = false;
      } else if (/:hover\b/.test(line)) {
        report(
          file,
          lineNo,
          'no-bare-hover',
          '主端 CSS 禁止裸 :hover（触屏粘滞），请包裹在 @media (hover: hover) and (pointer: fine) { ... } 内。',
        );
      }

      if (/rgba\(\s*(24\s*,\s*(48|54)\s*,\s*(92|108)|30\s*,\s*75\s*,\s*145)|#1e78ff|#2f80ed/i.test(line)) {
        report(
          file,
          lineNo,
          'no-legacy-blue',
          '禁止在主端混入孤立亮蓝阴影或交互色，请改用 styles/tokens.css 的暖纸白/暖橙语义 Token。',
        );
      }
    }
  });

  if (braceDiff !== 0) {
    report(file, lines.length, 'css-brace-balance', `CSS 花括号不平衡 (diff=${braceDiff})，请检查拆分或嵌套边界。`);
  }

  if (rel.startsWith('web/src/styles/kids/') && lines.length > 1050) {
    report(
      file,
      lines.length,
      'css-max-lines',
      `模块化样式文件超过 1050 行 (${lines.length})，请按功能子域继续拆分，避免退化为巨石样式表。`,
    );
  }

  if (rel === 'web/src/styles/kids/reader.css') {
    if (/\.kids-reader-img-box\s*\{[^}]*(?<![a-z-])height\s*:\s*100d?vh/s.test(text)) {
      report(file, 1, 'reader-img-box-ar-lock', '.kids-reader-img-box 禁止写死 height: 100dvh（会破坏归一化点读热区对齐），请使用 height: auto; max-height: 100dvh; aspect-ratio。');
    }
    if (/\.kids-flip-zone\s*\{[^}]*position\s*:\s*static/s.test(text)) {
      report(file, 1, 'reader-flip-floating', '.kids-flip-zone 必须悬浮在书本页面边缘之上（position: absolute），不得占用书本左右宽度。');
    }
    const pageIndMatch = text.match(/(?:^|\n)\.kids-page-indicator\s*\{([^}]*)\}/);
    if (pageIndMatch && !/\btop\s*:/.test(pageIndMatch[1])) {
      report(file, 1, 'reader-page-indicator-top', '.kids-page-indicator 必须定位在顶部正中（top:...），避免被底部提示框遮挡。');
    }
  }

  if (rel === 'web/src/styles/kids/shell.css') {
    if (!/-webkit-tap-highlight-color\s*:\s*transparent/.test(text)) {
      report(file, 1, 'no-tap-highlight', 'shell.css 必须全局声明 -webkit-tap-highlight-color: transparent，防止 Android WebView 点击黑胶/按钮出现蓝色矩形。');
    }
  }

  if (rel === 'web/src/styles/kids/vinyl.css') {
    const activeBefore = text.match(/\.ncm-line\.active::before\s*\{([^}]*)\}/);
    if (activeBefore && /\bwidth\s*:/.test(activeBefore[1])) {
      report(file, 1, 'vinyl-no-active-left-bar', '快乐听高亮字幕禁止添加行首竖线，仅保留暖白光带与暖橙加粗文字。');
    }
    const rateBtn = text.match(/(?:^|\n)\.ncm-rate-btn\s*\{([^}]*)\}/);
    if (rateBtn && (!/width\s*:\s*auto/.test(rateBtn[1]) || !/white-space\s*:\s*nowrap/.test(rateBtn[1]))) {
      report(file, 1, 'vinyl-rate-btn-auto-width', '.ncm-rate-btn 必须声明 width: auto 与 white-space: nowrap，防止 1.25× 倍速按钮溢出。');
    }
  }

  if (rel === 'web/src/styles/kids/exam.css') {
    const topM = text.match(/(?:^|\n)\.kids-ex-top\s*\{([^}]*)\}/);
    const footM = text.match(/(?:^|\n)\.kids-ex-foot\s*\{([^}]*)\}/);
    if ((topM && !/position\s*:\s*absolute/.test(topM[1])) || (footM && !/position\s*:\s*absolute/.test(footM[1]))) {
      report(file, 1, 'stage-floating-chrome', '练习页顶栏/底栏必须 position: absolute 悬浮不占内容高度，与绘本阅读页保持全屏一致。');
    }
  }

  if (rel === 'web/src/styles/kids/stages.css') {
    const wcTop = text.match(/\.kids-wc-shell\s+\.kids-ex-top\s*\{([^}]*)\}/);
    const wcDots = text.match(/(?:^|\n)\.kids-wc-dots\s*\{([^}]*)\}/);
    if ((wcTop && !/position\s*:\s*absolute/.test(wcTop[1])) || (wcDots && !/position\s*:\s*absolute/.test(wcDots[1]))) {
      report(file, 1, 'stage-floating-chrome', '单词页顶栏/页点必须 position: absolute 悬浮不占内容高度，与绘本阅读页保持全屏一致。');
    }
  }

  if (rel === 'web/src/styles/kids/shelf.css') {
    const heroTagMatch = text.match(/\.kids-hero-tag\s*\{([^}]*)\}/s);
    if (heroTagMatch && !/white-space\s*:\s*nowrap/.test(heroTagMatch[1])) {
      report(file, 1, 'hero-tag-nowrap', '.kids-hero-tag 必须声明 white-space: nowrap，防止手机横屏徽章折行成“110/课”。');
    }
    const lessonCardMatch = text.match(/(?:^|\n)\.kids-lesson-card\s*\{([^}]*)\}/);
    if (lessonCardMatch && (!/overflow\s*:\s*hidden/.test(lessonCardMatch[1]) || !/min-width\s*:\s*0/.test(lessonCardMatch[1]))) {
      report(file, 1, 'lesson-card-overflow-lock', '.kids-lesson-card 必须声明 min-width: 0 与 overflow: hidden，防止长标题或大图撑宽卡片裁切封面。');
    }
  }

  if (rel === 'web/src/styles/base.css' && !/\.cl-word-btn\s*\{/.test(text)) {
    report(file, 1, 'word-btn-reset', 'base.css 必须声明 .cl-word-btn 透明按钮基底，防止配音/歌词页单词出现浏览器默认灰框。');
  }

  if (rel === 'web/src/styles/kids/home.css') {
    const viewAllMatch = text.match(/(?:^|\n)\.kids-view-all-strip\s*\{([^}]*)\}/);
    if (viewAllMatch && /writing-mode\s*:\s*vertical-rl/.test(viewAllMatch[1])) {
      report(file, 1, 'view-all-vertical-safe', '.kids-view-all-strip 禁止直接设 writing-mode: vertical-rl（会导致 flex-direction: column 下箭头圆点偏移出框），请只写在内部 .kids-view-all-label 上。');
    }
    const scIcoMatch = text.match(/(?:^|\n)\.kids-shortcut-ico\s*\{([^}]*)\}/);
    if (scIcoMatch && !/flex\s*:\s*0\s+0\s+auto|flex-shrink\s*:\s*0/.test(scIcoMatch[1])) {
      report(file, 1, 'shortcut-ico-no-shrink', '.kids-shortcut-ico 必须声明 flex-shrink: 0 / aspect-ratio: 1 / 1，防止顶栏图标被挤压拉伸变形。');
    }
  }
}

function checkJsFile(file) {
  const rel = path.relative(root, file).replace(/\\/g, '/');
  const text = fs.readFileSync(file, 'utf8');
  if (rel === 'web/src/components/CourseImg.jsx' && !/optimizeCdnImg/.test(text)) {
    report(file, 1, 'course-img-webp', 'CourseImg.jsx 必须调用 optimizeCdnImg 进行 CDN WebP 缩略压缩，避免首开拉取 500–730KB 原图。');
  }
  if (/web\/src\/components\/kids\/(KidsLessonWordsStage|KidsLessonExamStage)\.jsx$/.test(rel) && /\b(kids-sp-modes|ncm-mode-bar|ncm-mode-chip)\b/.test(text)) {
    report(file, 1, 'unified-stage-nav', '同层级学习舞台（阅读/单词/练习/快乐听）必须统一使用 kids-mode-group / kids-mode-tile 导航栏，禁止退回旧分裂样式。');
  }
  if (/\b(kids-sp-bar(?!-)|kids-sp-modes|kids-sp-mode-btn)\b/.test(text) && /\.jsx$/.test(rel)) {
    report(file, 1, 'no-legacy-sp-bar', '禁止在 JSX 中继续使用旧版 kids-sp-bar / kids-sp-modes，请统一复用 KidsStageTopBar 或 kids-seg-tabs。');
  }
  if (rel === 'web/src/pages/Favorites.jsx' && /\b(kids-book-cover-wrap|kids-book-corner)\b/.test(text)) {
    report(file, 1, 'no-missing-fav-classes', 'Favorites.jsx 必须使用已定义的 kids-book-cover-box / kids-corner-tag，禁止引用失效样式名。');
  }
  if (/web\/src\/(pages\/CourseLesson|components\/kids\/KidsCourseBook)\.jsx$/.test(rel) && !/courseCapabilities/.test(text)) {
    report(file, 1, 'capability-guard', 'CourseLesson.jsx 与 KidsCourseBook.jsx 必须通过 lib/courseCapabilities.js 统一推导媒体能力导航。');
  }
  if (/web\/src\/components\/kids\/(KidsLessonWordsStage|KidsLessonExamStage)\.jsx$/.test(rel) && !/useSwipeNav/.test(text)) {
    report(file, 1, 'swipe-enabled-stages', '单词与练习舞台必须接入 useSwipeNav 支持左右滑动切换卡片/题目。');
  }
  if (rel === 'web/src/components/kids/KidsVideoStage.jsx' && (!/KidsStageTopBar/.test(text) || !/controls-hidden/.test(text))) {
    report(file, 1, 'video-stage-auto-hide', 'KidsVideoStage 音频与视频双模式都必须复用 KidsStageTopBar 并支持 controls-hidden 自动隐藏。');
  }
  if (rel === 'web/src/components/kids/KidsVideoStage.jsx' && /\b(ncm-mode-bar|ncm-mode-chip)\b/.test(text)) {
    report(file, 1, 'unified-stage-nav', '快乐听顶栏必须统一使用 kids-mode-group / kids-mode-tile 导航栏，禁止退回 ncm-mode-bar。');
  }
  if (/web\/src\/components\/kids\/(KidsCourseReader|KidsIntensiveReader)\.jsx$/.test(rel) && /\bkids-zh-btn\b/.test(text)) {
    report(file, 1, 'reader-hint-minimal', '绘本阅读页右下提示框不得重复放置 A/中 语言切换按钮（统一在设置中切换），收起仅保留单箭头 ▼。');
  }
  if (/web\/src\/components\/kids\/(KidsLessonWordsStage|KidsLessonExamStage)\.jsx$/.test(rel) && !/controls-hidden/.test(text)) {
    report(file, 1, 'stage-auto-hide', '单词/练习舞台必须支持 controls-hidden 自动隐藏与轻触显隐，与绘本阅读页保持一致。');
  }
  const lines = text.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;

    if (/\.scrollIntoView\s*\(/.test(line)) {
      report(
        file,
        lineNo,
        'no-scroll-into-view',
        'Android WebView 内禁止调用 Element.scrollIntoView()（会触发外层 100dvh 视口整体上移），请改用 container.scrollTo()。',
      );
    }

    if (/\bisKidsLandscape\b/.test(line)) {
      report(
        file,
        lineNo,
        'no-dual-track-branch',
        '单轨 v2.0 架构禁止重新引入 isKidsLandscape 双轨分支，请用响应式 CSS 或 useViewport() 的 isDesktop（仅 /admin）控制。',
      );
    }

    if (/layouts\/AppShell|\bAppShell\b/.test(line)) {
      report(
        file,
        lineNo,
        'no-legacy-appshell',
        '禁止重新引入已废弃的 AppShell，主端统一使用 KidsLandscapeShell。',
      );
    }
  });
}

const cssFiles = walk(webSrc, /\.css$/);
const jsFiles = walk(webSrc, /\.(js|jsx|ts|tsx)$/);

cssFiles.forEach(checkCssFile);
jsFiles.forEach(checkJsFile);

if (violations.length > 0) {
  console.error(`\n[lint:ui] FAILED with ${violations.length} UI guardrail violation(s):\n`);
  for (const v of violations) {
    console.error(`  - ${v.rel}:${v.line} [${v.rule}] ${v.message}`);
  }
  console.error('\nFix all violations above before committing (see appui/UI_DESIGN_SYSTEM_V2.md).\n');
  process.exit(1);
}

console.log(`[lint:ui] OK (${cssFiles.length} CSS files, ${jsFiles.length} JS/JSX files, 0 guardrail violations)`);
