# EnglishBooks (`趣听绘本 · LittleRead`) — Agent 开发与设计约束

本文件定义本仓库现行架构约定、UI/UX 设计红线、前端工程约束及发布 SOP。任何在本仓库修改代码的 Agent 或开发者均须遵守。

## 1. 技术栈与目录边界
- **后端**：`server/`（Express + TypeScript + `better-sqlite3` WAL），单端口 `4100` 同时托管 SPA、API 与 `/media/*` 静态媒体流。
- **前端**：`web/`（React 19 + React Router 7 + Vite + `oxlint`），所有页面级路由采用 `React.lazy` 按需加载。
- **原生套壳**：`android/`（极简 Kotlin WebView 壳 `xyz.littleread.app`，`sensorLandscape` 锁横屏、挖孔全屏、`WebAssetCache` 静态包热更新与 Release 签名云构建）。
- **非入库数据**：`media/`（10,298 个成品媒体）、`data/englishbooks.db` 与 `data/courses.db`（75 MB）**不进 Git**，Docker 部署时通过宿主机卷挂载注入。
- **常用校验命令**：提交前必须通过 `npm run verify:all`（Phase 1 校验 + UI 静态硬门禁 `npm run lint:ui` + 后端 `typecheck`/`build`/`test:api` + 前端 `oxlint`/`vite build`，须保证 0 warnings / 0 errors / 0 UI 门禁违规）。

## 2. UI 架构与视觉设计红线（唯一真源：`appui/UI_DESIGN_SYSTEM_V2.md`）
1. **「1 + 1」单轨架构（禁止回退多轨分叉）**
   - **唯一用户主端**：[KidsLandscapeShell.jsx](web/src/layouts/KidsLandscapeShell.jsx) 统一承载手机横屏、Pad 横屏（4:3 / 16:10）与 PC 宽屏画布；PC 端通过滚轮横滑与宽屏弹性尺寸复用同一横屏 UI，手机竖屏浏览器展示全屏暖纸白横屏旋转引导页（可轻点兜底继续）。**严禁重新引入 `AppShell` 或在页面内编写 `if (isKidsLandscape)` 双份 `return`。**
   - **唯一独立运营后台**：`/admin`（[Admin.jsx](web/src/pages/Admin.jsx)）仅管理员可见，宽屏展示完整表格，窄横屏自动切为紧凑卡片；其私有样式仅通过 `web/src/styles/admin.css` 懒加载引入。
   - **路由兼容**：`/books` 自动重定向至 `/courses?section=intensive-books`（全站统一命名「动画精讲」），`/me` 重定向至 `/settings`，`/courses/collection/:slug` 重定向至分类书架。
2. **统一暖纸白体系与圆角规范**
   - 主端统一采用暖纸白底（`#FAF8F4` / `#FBF7EF`）+ 品牌暖橙（`#E56A2C`）单主题，所有色值与阴影统一来自 `web/src/styles/tokens.css`，禁止混入孤立亮蓝阴影或无效暗黑覆写。
   - 交互型按钮、筛选器、输入框统一 **`10px`（`8px–10px`）轻圆角矩形**，内容卡片 `14px–18px`；`999px` 胶囊仅用于非交互状态徽章，圆形仅用于纯图标播放键/返回圆钮/唱片/头像。
   - 所有 `:hover` 样式必须包裹在 `@media (hover: hover) and (pointer: fine)` 内；核心弹窗（设置/搜索/查词/提示）静态合入所属页禁止单独懒加载；WebView 内严禁调用 `Element.scrollIntoView()`（改用 `container.scrollTo()`）。
   - **「去网页感」与视觉一致性铁律**：严禁暴露原生浏览器蓝复选框、原生灰滚动条、默认黑焦点框、Android WebView 默认蓝色点击高亮（全局必须 `-webkit-tap-highlight-color: transparent`）及成人后台文案（`管理员/后台/SM-2` 不得出现在儿童主视图）；
   - **同层级学习舞台统一导航 & 全屏自动显隐规范**：阅读（F05/F06）/ 点读 / 单词 / 练习（F08）/ 快乐听（F07）/ 动画（video）/ 配音（dub）全舞台**必须共用** [KidsStageTopBar.jsx](web/src/components/kids/KidsStageTopBar.jsx)（半透明暖白毛玻璃悬浮 `.kids-float-circle` + `.kids-mode-group` / `.kids-mode-tile` + `.kids-float-tile`），且顶/底控条一律 **`position: absolute` 悬浮（不占主内容高度）+ 3.8s 自动淡出、轻触空白区显隐切换**；**媒体驱动能力导航唯一真源为 [courseCapabilities.js](web/src/lib/courseCapabilities.js)**：仅图片数 `> 1` 显示 **`阅读`**（单图带交互热区显示 **`点读`**，单图封面禁挂 `阅读`）；有音频显示 **`快乐听`**（加载 SRT/句子）；有视频显示 **`动画`**（纯黑 `#000000` 背景、同款毛玻璃自动隐藏、右上仅 `[列表][设置]` 无冗余 `全屏` 按钮）；测验题干/选项禁现原生 `<audio controls>` 进度条（统一转换为圆润暖橙小喇叭图标）；首页顶栏快捷图标保持扁平无厚白内边且 `1:1` 不拉伸，首页/书架/课时列表统一渲染真实封面并采用 `object-fit: cover` 等比铺满（禁伪文字卡片）；单词与练习必须接入 `useSwipeNav` 支持左右滑动切换；`.kids-view-all-strip` 禁在 flex-column 容器设 `writing-mode: vertical-rl`；阅读页右下提示框不得重复放 `A/中`（收起仅留单箭头 `▼`），页码固定顶部居中；快乐听右上固定 `[双语] [定时(实时 MM:SS)] [列表(抽屉快跳)]`、左下支持「列表循环 ⇄ 单曲循环」，**高亮歌词禁加行首竖线**（仅暖白光带+暖橙加粗）；含多字符动态文案按钮（如 `1.25×` 倍速）严禁写死窄方框（须 `width: auto; white-space: nowrap; font-variant-numeric: tabular-nums`）；F07 黑胶与歌词严禁套左右白框；F08/F09b 选项卡片严禁“白框套白框”。
   - **全分类书架卡片统一（Peppa Pig 样式）**：全部板块所有合集（无论 1 册、2 册还是多册）统一复用无简介 `.kids-book-tile`（`1:1` `object-fit: cover` 封面 + 标题 + 单行 `XX 课` / 能力徽章），严禁按册数分叉渲染 `kids-hero-book-card` / `kids-hero-desc`；由 `scripts/lint-ui.mjs` 的 `uniform-shelf-cards` 在 CI 强制拦截。
   - **CI 拦截机制**：`.github/workflows/ci.yml` 在每次 `push` 到 `main` 与 PR 时自动执行 `server:typecheck`、`server:build`、`web:lint`、`lint:ui`、`test:ui-helpers`、`web:build`。
   - 强制改密态（`mustChangePassword = true`）下必须隐藏二级页返回按钮，禁止绕过改密守卫。
3. **设计真源与自动化验证索引**
   - 现行 UI 设计规范：[appui/UI_DESIGN_SYSTEM_V2.md](appui/UI_DESIGN_SYSTEM_V2.md)
   - 原生套壳防露馅规范：[appui/APP_ARCHITECTURE_AND_SHELL_SPEC.md](appui/APP_ARCHITECTURE_AND_SHELL_SPEC.md)
   - 交互视觉参考图集：[appui/README.md](appui/README.md) 及 `appui/references/01~13`
   - 自动化 UI 验证 Skill（pstack 闭环）：[.agents/skills/verify-littleread/SKILL.md](.agents/skills/verify-littleread/SKILL.md)
   - 视觉品味盲审 Rubric：[.agents/skills/verify-littleread/VISUAL_RUBRIC.md](.agents/skills/verify-littleread/VISUAL_RUBRIC.md)
   - 用户视角功能地图（F01–F11）：[.agents/skills/verify-littleread/features/core-pages.md](.agents/skills/verify-littleread/features/core-pages.md)

## 3. 前端 CSS 模块化与数据工程约束
1. **模块化 CSS 分层（禁止堆砌单文件巨石样式）**
   - `web/src/styles/tokens.css`：全局唯一设计 Token；
   - `web/src/styles/base.css`：跨页共享按钮、表单、徽章、加载器与弹窗基底；
   - `web/src/styles/kids/{shell,home,shelf,reader,stages,exam,vinyl,subpages}.css`：按功能域拆分的主端样式（单文件硬上限 `1,050` 行，由 `scripts/lint-ui.mjs` 自动拦截）；
   - `web/src/styles/admin.css`：仅由 `Admin.jsx` 懒加载的独立后台样式。
2. **数据、安全默认拒绝与 CI 兜底红线（`scripts/lint-security.mjs`）**
   - 后端只读目录（`catalogCache.ts`）与鉴权缓存变更后必须保持对应失效路径；严禁绕过参数化查询与安全回归用例（`server/tests/`）。
   - **默认鉴权与媒体保护**：除 `/api/health` 与 `/api/auth/{login,register}`（邀请码门禁）外，所有 `/api/*` 挂载点必须显式归类并挂 `requireAuth` / `requireAdmin`；`/media` 与 `/course-media` 必须挂 `requireMediaAuth`（支持 `Bearer` 或 `HttpOnly; SameSite=Lax; Secure` Cookie `lr_media_token`，`/auth/me` 自动无感刷新、`/logout` 清除）并返回 `Cache-Control: private`；严禁对认证接口或媒体使用 `Cache-Control: public`。
   - **最小暴露与响应头**：`GET /api/health` 仅允许返回 `{"ok":true}`（禁止暴露书目数、`mediaReady`、`coursesReady` 或版本）；保持 `CSP`、`X-Robots-Tag: noindex, nofollow`、`COOP: same-origin`、`CORP: same-origin` 与 `web/public/robots.txt`（`Disallow: /`）；SPA 回退必须对 dotfiles（`/.env`、`/.git/HEAD`）与缺失静态后缀返回 `404`；`sw.js` 跳过 `/course-media/` 与 `/robots.txt`。
   - **CI 门禁**：`scripts/lint-security.mjs` 已串联进 `npm run verify:all`、`.github/workflows/ci.yml` 及 `release-docker.yml` 构建前置门禁，任一违规禁止合并与发版。
   - 本仓库为**公开仓库**：严禁将 `.jks` 签名密钥、密码、私钥或真实生产域名/凭据提交进 Git。

## 4. 验收与生产发布 SOP
1. **pstack 四层自动化 UI 闭环验收**：任何涉及布局、交互或视觉样式的改动，必须严格执行 [.agents/skills/verify-littleread/SKILL.md](.agents/skills/verify-littleread/SKILL.md)：
   - ① 静态硬门禁：`npm run web:lint` + `npm run lint:ui`（0 违规）；
   - ② 真实浏览器取证：仅使用 `magpie-browser`（严禁 Playwright/CDP）运行 [scripts/ui-audit-probe.js](scripts/ui-audit-probe.js)，覆盖横屏手机（`844×390`）、iPad 4:3（`1024×768`）、PC 宽屏（`1440×900`）与竖屏引导（`390×844`），核验控制台 **0 报错**；
   - ③ 独立上下文盲审：启动全新空白上下文 `research` (`pro`) Visual Taste Judge，对照 `VISUAL_RUBRIC.md` 与 `appui/references/` 盲审打分，**`< 8.5` 自动返工、`>= 8.5` 方可放行**；
   - ④ 人的审美纠偏回写：若用户指出新的审美取舍，必须同步更新 `VISUAL_RUBRIC.md` 与 `UI_DESIGN_SYSTEM_V2.md` 防止后续回归。
2. **版本与构建流水线**：
   - Web / Docker 服务：推送 Git Tag `vX.Y.Z` 触发 `.github/workflows/release-docker.yml` 构建推送 `ghcr.io/mrgolftech/englishbooks:vX.Y.Z`（纯 Web 改动手机 App 重启即可通过 `WebAssetCache` 自动热更，无需重装 APK）；
   - Android 原生壳：仅当 `android/` 有变更时推送 `app-vX.Y.Z` 触发 `.github/workflows/build-android-apk.yml`（使用 GitHub Secrets 持久化 Release 签名，支持覆盖安装零重登）。
3. **无损升级生产节点（`yt` · `huiben.1616516.xyz`）**：
   - 升级前必须先对 `data/englishbooks.db` 执行 SQLite 在线 `backup()` 热备并备份 `docker-compose.yml`；
   - 先 `docker pull` 新镜像再更新 `docker-compose.yml` 并 `docker compose up -d`；
   - 升级后必须核验：容器 `healthy`、`PRAGMA integrity_check = ok`、`PRAGMA foreign_key_check = []`、核心业务表行数前后一致、本地与公网 `/api/health` 及 `/app-shell-manifest.json` 正常，并同步更新 `linux-vps-ops` 运维台账。
