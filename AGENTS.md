# EnglishBooks (`趣听绘本 · LittleRead`) — Agent 开发与设计约束

本文件定义本仓库现行架构约定、UI/UX 设计红线、前端工程约束及发布 SOP。任何在本仓库修改代码的 Agent 或开发者均须遵守。

## 1. 技术栈与目录边界
- **后端**：`server/`（Express + TypeScript + `better-sqlite3` WAL），单端口 `4100` 同时托管 SPA、API 与 `/media/*` 静态媒体流。
- **前端**：`web/`（React 19 + React Router 7 + Vite + `oxlint`），所有页面级路由采用 `React.lazy` 按需加载。
- **原生套壳**：`android/`（极简 Kotlin WebView 壳 `xyz.littleread.app`，`sensorLandscape` 锁横屏、挖孔全屏、`WebAssetCache` 静态包热更新与 Release 签名云构建）。
- **非入库数据**：`media/`（10,298 个成品媒体）、`data/englishbooks.db` 与 `data/courses.db`（75 MB）**不进 Git**，Docker 部署时通过宿主机卷挂载注入。
- **常用校验命令**：提交前必须通过 `npm run verify:all`（Phase 1 校验 + 后端 `typecheck`/`build`/`test:api` + 前端 `oxlint`/`vite build`，须保证 0 warnings / 0 errors）。

## 2. UI 架构与视觉设计红线（唯一真源：`appui/UI_DESIGN_SYSTEM_V2.md`）
1. **「1 + 1」单轨架构（禁止回退多轨分叉）**
   - **唯一用户主端**：[KidsLandscapeShell.jsx](web/src/layouts/KidsLandscapeShell.jsx) 统一承载手机横屏、Pad 横屏（4:3 / 16:10）与 PC 宽屏画布；PC 端通过滚轮横滑与宽屏弹性尺寸复用同一横屏 UI，手机竖屏浏览器由顶部轻提示引导横屏。**严禁重新引入 `AppShell` 或在页面内编写 `if (isKidsLandscape)` 双份 `return`。**
   - **唯一独立运营后台**：`/admin`（[Admin.jsx](web/src/pages/Admin.jsx)）仅管理员可见，宽屏展示完整表格，窄横屏自动切为紧凑卡片；其私有样式仅通过 `web/src/styles/admin.css` 懒加载引入。
   - **路由兼容**：`/books` 自动重定向至 `/courses?section=intensive-books`（全站统一命名「动画精讲」），`/me` 重定向至 `/settings`，`/courses/collection/:slug` 重定向至分类书架。
2. **统一暖纸白体系与圆角规范**
   - 主端统一采用暖纸白底（`#FAF8F4` / `#FBF7EF`）+ 品牌暖橙（`#E56A2C`）单主题，所有色值与阴影统一来自 `web/src/styles/tokens.css`，禁止混入孤立亮蓝阴影或无效暗黑覆写。
   - 交互型按钮、筛选器、输入框统一 **`10px`（`8px–10px`）轻圆角矩形**，内容卡片 `14px–18px`；`999px` 胶囊仅用于非交互状态徽章，圆形仅用于纯图标播放键/返回圆钮/唱片/头像。
   - 所有 `:hover` 样式必须包裹在 `@media (hover: hover) and (pointer: fine)` 内；核心弹窗（设置/搜索/查词/提示）静态合入所属页禁止单独懒加载；WebView 内严禁调用 `Element.scrollIntoView()`（改用 `container.scrollTo()`）。
   - 强制改密态（`mustChangePassword = true`）下必须隐藏二级页返回按钮，禁止绕过改密守卫。
3. **设计真源索引**
   - 现行 UI 设计规范：[appui/UI_DESIGN_SYSTEM_V2.md](appui/UI_DESIGN_SYSTEM_V2.md)
   - 原生套壳防露馅规范：[appui/APP_ARCHITECTURE_AND_SHELL_SPEC.md](appui/APP_ARCHITECTURE_AND_SHELL_SPEC.md)
   - 交互视觉参考图集：[appui/README.md](appui/README.md) 及 `appui/references/01~13`

## 3. 前端 CSS 模块化与数据工程约束
1. **模块化 CSS 分层（禁止堆砌单文件巨石样式）**
   - `web/src/styles/tokens.css`：全局唯一设计 Token；
   - `web/src/styles/base.css`：跨页共享按钮、表单、徽章、加载器与弹窗基底；
   - `web/src/styles/kids/{shell,home,shelf,reader,stages,subpages}.css`：按功能域拆分的主端样式；
   - `web/src/styles/admin.css`：仅由 `Admin.jsx` 懒加载的独立后台样式。
2. **数据与缓存一致性**
   - 后端只读目录（`catalogCache.ts`）与鉴权缓存变更后必须保持对应失效路径；严禁绕过参数化查询与安全回归用例（`server/tests/`）。
   - 本仓库为**公开仓库**：严禁将 `.jks` 签名密钥、密码、私钥或真实生产域名/凭据提交进 Git。

## 4. 验收与生产发布 SOP
1. **多视口实机验收**：涉及布局、交互或样式的改动，必须使用 `magpie-browser` 覆盖横屏手机（`844×390`）、Pad（`1024×768`）、PC 宽屏（`1440×900`）与独立 `/admin`，核验业务控制台 **0 报错**。
2. **版本与构建流水线**：
   - Web / Docker 服务：推送 Git Tag `vX.Y.Z` 触发 `.github/workflows/release-docker.yml` 构建推送 `ghcr.io/mrgolftech/englishbooks:vX.Y.Z`（纯 Web 改动手机 App 重启即可通过 `WebAssetCache` 自动热更，无需重装 APK）；
   - Android 原生壳：仅当 `android/` 有变更时推送 `app-vX.Y.Z` 触发 `.github/workflows/build-android-apk.yml`（使用 GitHub Secrets 持久化 Release 签名，支持覆盖安装零重登）。
3. **无损升级生产节点（`yt` · `huiben.1616516.xyz`）**：
   - 升级前必须先对 `data/englishbooks.db` 执行 SQLite 在线 `backup()` 热备并备份 `docker-compose.yml`；
   - 先 `docker pull` 新镜像再更新 `docker-compose.yml` 并 `docker compose up -d`；
   - 升级后必须核验：容器 `healthy`、`PRAGMA integrity_check = ok`、`PRAGMA foreign_key_check = []`、核心业务表行数前后一致、本地与公网 `/api/health` 及 `/app-shell-manifest.json` 正常，并同步更新 `linux-vps-ops` 运维台账。
