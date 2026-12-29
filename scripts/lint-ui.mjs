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
    const activePill = text.match(/(?:^|\n)\.kids-font-pill\.active\s*\{([^}]*)\}/);
    if (activePill && /background\s*:\s*var\(--kids-surface\)/.test(activePill[1])) {
      report(file, 1, 'settings-active-pill-contrast', '.kids-font-pill.active 禁止使用弱对比白底（避免与浅橙未选中态反转），请使用实心品牌暖橙高亮。');
    }
    const switchOff = text.match(/(?:^|\n)\.kids-switch\s*\{([^}]*)\}/);
    if (switchOff && /border\s*:\s*none/.test(switchOff[1])) {
      report(file, 1, 'settings-switch-border', '.kids-switch 关闭态必须保留可见描边与对比底色，防止浅底上看不清开关轮廓。');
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
    const timeMatches = text.match(/\.kids-vid-cinema\s+\.ncm-time\s*\{/g) || [];
    if (timeMatches.length > 1) {
      report(file, 1, 'vinyl-no-duplicate-time-rule', 'vinyl.css 禁止重复定义 .kids-vid-cinema .ncm-time（易导致浅底白字不可读）。');
    }
    const vidCinema = text.match(/(?:^|\n)\.kids-vid-cinema\s*\{([^}]*)\}/);
    if (!vidCinema || !/background\s*:\s*#000(000)?\b/i.test(vidCinema[1])) {
      report(file, 1, 'video-black-bg', '.kids-vid-cinema 视频播放背景必须为纯黑 #000000，符合观影习惯。');
    }
    if (/\.kids-vid-bg\b/.test(text)) {
      report(file, 1, 'video-black-bg', 'vinyl.css 禁止保留浅色模糊视频底图 .kids-vid-bg，视频舞台统一纯黑 #000000。');
    }
  }

  if (rel === 'web/src/styles/kids/exam.css') {
    const topM = text.match(/(?:^|\n)\.kids-ex-top\s*\{([^}]*)\}/);
    const footM = text.match(/(?:^|\n)\.kids-ex-foot\s*\{([^}]*)\}/);
    if ((topM && !/position\s*:\s*absolute/.test(topM[1])) || (footM && !/position\s*:\s*absolute/.test(footM[1]))) {
      report(file, 1, 'stage-floating-chrome', '练习页顶栏/底栏必须 position: absolute 悬浮不占内容高度，与绘本阅读页保持全屏一致。');
    }
    if (!/\.cl-exam-html\s+audio\s*\{[^}]*display\s*:\s*none/i.test(text)) {
      report(file, 1, 'exam-no-native-audio', 'exam.css 必须保留 .cl-exam-html audio { display: none !important; } 兜底隐藏原生音频条。');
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
    const tagMatch = text.match(/\.kids-book-tile-tag\s*\{([^}]*)\}/s);
    if (tagMatch && !/white-space\s*:\s*nowrap/.test(tagMatch[1])) {
      report(file, 1, 'tile-tag-nowrap', '.kids-book-tile-tag 必须声明 white-space: nowrap，防止徽章折行。');
    }
    const lessonCardMatch = text.match(/(?:^|\n)\.kids-lesson-card\s*\{([^}]*)\}/);
    if (lessonCardMatch && (!/overflow\s*:\s*hidden/.test(lessonCardMatch[1]) || !/min-width\s*:\s*0/.test(lessonCardMatch[1]))) {
      report(file, 1, 'lesson-card-overflow-lock', '.kids-lesson-card 必须声明 min-width: 0 与 overflow: hidden，防止长标题或大图撑宽卡片裁切封面。');
    }
    for (const sel of ['\\.kids-book-cover-box\\s+img', '\\.kids-lesson-cover-wrap\\s+img']) {
      const m = text.match(new RegExp(`(?:^|\\n)${sel}\\s*\\{([^}]*)\\}`));
      if (!m || !/object-fit\s*:\s*cover/.test(m[1])) {
        report(file, 1, 'uniform-cover-fit', `${sel.replace(/\\/g, '')} 必须声明 object-fit: cover 保持全分类封面尺寸一致且无比例拉伸。`);
      }
    }
    if (/\.kids-shelf-hero-grid|\.kids-hero-book-card|\.kids-hero-desc|\.kids-hero-side-card/.test(text)) {
      report(file, 1, 'uniform-shelf-cards', 'shelf.css 禁止保留差异化的 .kids-hero-* / 简介卡片样式，全站书架统一使用 Peppa Pig 风格的 .kids-book-tile 卡片。');
    }
    if (/\.kids-book-cover-box\s+img\s*\{[^}]*object-fit\s*:\s*contain/i.test(text)) {
      report(file, 1, 'uniform-cover-fit', 'shelf.css 禁止在 .kids-book-cover-box img 覆写 object-fit: contain，须统一保持 object-fit: cover。');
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
    if (scIcoMatch && !/border\s*:\s*none/.test(scIcoMatch[1])) {
      report(file, 1, 'home-shortcut-flat', '.kids-shortcut-ico 必须扁平无厚白内边（border: none），与产品 Logo 风格保持一致。');
    }
    const homeCardImg = text.match(/(?:^|\n)\.kids-home-card-media\s+img\s*\{([^}]*)\}/);
    if (!homeCardImg || !/object-fit\s*:\s*cover/.test(homeCardImg[1])) {
      report(file, 1, 'uniform-cover-fit', '.kids-home-card-media img 必须声明 object-fit: cover 统一铺满无拉伸。');
    }
    if (/\.is-contain\b/.test(text)) {
      report(file, 1, 'uniform-cover-fit', 'home.css 禁止保留 .is-contain，所有课程封面统一使用 object-fit: cover。');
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
  if (/web\/src\/components\/kids\/(KidsVideoStage|KidsVideoSettingsModal)\.jsx$/.test(rel) && /全屏播放|toggleFullscreen/.test(text)) {
    report(file, 1, 'video-no-fullscreen-btn', '视频播放页与设置弹窗禁止再出现「全屏」按钮/开关（App 已全屏展示）。');
  }
  if (rel === 'web/src/components/kids/KidsCoursesHome.jsx') {
    if (/boxShadow\s*:[^}]*0\s+3px\s+0/.test(text)) {
      report(file, 1, 'home-shortcut-flat', 'KidsCoursesHome 顶栏快捷按钮须保持扁平风格，禁止使用 0 3px 0 厚底立体阴影。');
    }
    if (/\bis-contain\b/.test(text)) {
      report(file, 1, 'uniform-cover-fit', 'KidsCoursesHome 禁止给封面加 is-contain，统一使用 object-fit: cover。');
    }
    if (/stats\?\.(activeDaysCount|vocabCount|dueReviewCount|completedBooksCount)\b/.test(text)) {
      report(file, 1, 'stats-nested-contract', 'KidsCoursesHome 必须从 stats.stats.* / stats.courseStats.* 读取嵌套统计字段，禁止误读顶层扁平字段。');
    }
  }
  if (rel === 'web/src/components/kids/KidsCourseBook.jsx' && /\b(hasIdenticalCovers|kids-lesson-badge-cover)\b/.test(text)) {
    report(file, 1, 'real-lesson-covers', 'KidsCourseBook 必须直接渲染真实封面图片（禁止退回伪文字卡片 hasIdenticalCovers）。');
  }
  if (rel === 'web/src/components/kids/KidsCategoryShelf.jsx' && /\b(isHeroFew|kids-shelf-hero-grid|kids-hero-book-card|kids-hero-desc|getFriendlyBookDesc)\b/.test(text)) {
    report(file, 1, 'uniform-shelf-cards', 'KidsCategoryShelf 禁止按册数分叉渲染简介/英雄大卡，全部分类统一使用无简介的 .kids-book-tile（Peppa Pig 样式）。');
  }
  if (rel === 'web/src/components/kids/KidsCategoryShelf.jsx' && (!/normalizeBookTitle/.test(text) || !/shortShelfLabel/.test(text))) {
    report(file, 1, 'shelf-clean-titles', 'KidsCategoryShelf 必须调用 shortShelfLabel() 与 normalizeBookTitle() 清洗侧栏与书卡标题。');
  }
  if (rel === 'web/src/components/kids/KidsIntensiveListenStage.jsx') {
    if (!/KidsStageTopBar/.test(text) || !/KidsMediaTransport/.test(text) || !/KidsVinylDisc/.test(text) || !/controls-hidden/.test(text)) {
      report(file, 1, 'intensive-listen-unified', '动画精讲快乐听必须复用 KidsStageTopBar / KidsMediaTransport / KidsVinylDisc 并支持 controls-hidden 自动隐藏。');
    }
  }
  if (/web\/src\/components\/kids\/(KidsCourseReader|KidsIntensiveReader)\.jsx$/.test(rel) && /\bkids-zh-btn\b/.test(text)) {
    report(file, 1, 'reader-hint-minimal', '绘本阅读页右下提示框不得重复放置 A/中 语言切换按钮（统一在设置中切换），收起仅保留单箭头 ▼。');
  }
  if (rel === 'web/src/components/kids/KidsCourseReader.jsx' && /aria-label="切换点读框"[\s\S]{0,160}<span>点读<\/span>/.test(text)) {
    report(file, 1, 'reader-no-dup-hotspot-label', '阅读页右上热区开关按钮不得与左上「点读」模式重名，请使用「热区 / 隐框」。');
  }
  if (/web\/src\/components\/kids\/(KidsCourseReader|KidsIntensiveReader)\.jsx$/.test(rel) && !/setNativeOrientation\('landscape'\)/.test(text)) {
    report(file, 1, 'reader-orientation-reset', '阅读页退出或切离阅读/录音模式时必须调用 setNativeOrientation(\'landscape\') 恢复横屏锁定。');
  }
  if (rel === 'web/src/layouts/KidsLandscapeShell.jsx' && !/setNativeOrientation\('landscape'\)/.test(text)) {
    report(file, 1, 'reader-orientation-reset', 'KidsLandscapeShell 必须在非阅读路由强制调用 setNativeOrientation(\'landscape\') 确保其他页面始终横屏。');
  }
  if (rel === 'web/src/components/kids/KidsDubbingStage.jsx') {
    if (!/KidsStageTopBar/.test(text)) {
      report(file, 1, 'dubbing-unified-topbar', 'KidsDubbingStage 必须复用 KidsStageTopBar 统一毛玻璃顶栏。');
    }
    if (/MicIcon[^>]*\/>\s*<span>伴奏<\/span>/.test(text)) {
      report(file, 1, 'dubbing-bg-music-icon', '配音页「伴奏」按钮禁止误用麦克风图标，请使用音符图标（KidsStageIcon kind="music"）。');
    }
  }
  if (/web\/src\/(pages\/(Notebooks|Review)|components\/kids\/KidsLessonWordsStage)\.jsx$/.test(rel)) {
    if (/间隔复习|自定义录入/.test(text)) {
      report(file, 1, 'no-adult-copy-kids', '儿童主视图禁止出现成人/后台文案（「间隔复习」「自定义录入」），请统一使用「每日复习」「手动添加」。');
    }
  }
  if (/web\/src\/(pages\/Notebooks|components\/kids\/KidsLessonWordsStage)\.jsx$/.test(rel) && !/cleanKidMeaning/.test(text)) {
    report(file, 1, 'use-clean-kid-meaning', '词卡与生词本必须调用 cleanKidMeaning() 清洗词典方括号与短语污染。');
  }
  if (rel === 'web/src/components/kids/KidsCourseBook.jsx' && !/cleanLessonTitle/.test(text)) {
    report(file, 1, 'use-clean-lesson-title', 'KidsCourseBook 必须调用 cleanLessonTitle() 清洗课程标题 SEO 尾巴。');
  }
  if (rel === 'web/src/components/kids/KidsStageIcons.jsx') {
    const audioCase = text.match(/case 'audio':([\s\S]*?)case 'music':/);
    if (audioCase && /M4 9\.5h4l5-4v13/.test(audioCase[1])) {
      report(file, 1, 'consistent-audio-headphone-icon', '快乐听 audio 图标必须与首页一致使用耳机造型，禁止退回喇叭声波图标。');
    }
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

const examSanitizerPath = path.join(root, 'server', 'src', 'utils', 'examSanitizer.ts');
if (fs.existsSync(examSanitizerPath)) {
  const sanText = fs.readFileSync(examSanitizerPath, 'utf8');
  const allowedMatch = sanText.match(/ALLOWED_TAGS\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
  if (allowedMatch && /['"]audio['"]/.test(allowedMatch[1])) {
    report(examSanitizerPath, 1, 'exam-no-native-audio', 'examSanitizer.ts 的 ALLOWED_TAGS 禁止包含 audio（防止测验出现原生浏览器播放器进度条）。');
  }
  if (/<audio\s+controls/i.test(sanText)) {
    report(examSanitizerPath, 1, 'exam-no-native-audio', 'examSanitizer.ts 禁止输出 <audio controls>，须转换为 .cl-exam-audio-chip 小喇叭按钮。');
  }
}

if (violations.length > 0) {
  console.error(`\n[lint:ui] FAILED with ${violations.length} UI guardrail violation(s):\n`);
  for (const v of violations) {
    console.error(`  - ${v.rel}:${v.line} [${v.rule}] ${v.message}`);
  }
  console.error('\nFix all violations above before committing (see appui/UI_DESIGN_SYSTEM_V2.md).\n');
  process.exit(1);
}

console.log(`[lint:ui] OK (${cssFiles.length} CSS files, ${jsFiles.length} JS/JSX files, 0 guardrail violations)`);
