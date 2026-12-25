# EnglishBooks (`趣听绘本 · LittleRead`) — Agent 开发与设计约束

本文件定义本仓库的架构约定、UI/UX 设计红线、前端工程约束及发布 SOP。任何在本仓库修改代码的 Agent 或开发者均须遵守。

## 1. 技术栈与目录边界
- **后端**：`server/`（Express + TypeScript + `better-sqlite3` WAL），单端口 `4100` 同时托管 SPA、API 与 `/media/*` 静态媒体流。
- **前端**：`web/`（React 19 + React Router 7 + Vite + `oxlint`），所有页面级路由采用 `React.lazy` 按需加载。
- **非入库数据**：`media/`（10,135 个成品媒体）与 `data/englishbooks.db` **不进 Git**，Docker 部署时通过宿主机卷挂载注入。
- **常用校验命令**：提交前必须通过 `npm run verify:all`（Phase 1 校验 + 后端 `typecheck`/`build`/`test:api` + 前端 `oxlint`/`vite build`）。

## 2. UI / 视觉设计约束
1. **圆角分层统一（禁止混搭大圆弧）**
   - 交互型控件（筛选按钮、状态按钮、常规按钮、输入框/搜索框）统一使用**轻圆角矩形（`8px–10px`，`--radius-sm`）**，按钮内计数徽标使用 `6px` 小圆角。
   - 卡片与面板容器统一使用 **`14px`（`--radius-md`）**。
   - 全圆胶囊（`--radius-pill` / `999px`）**仅允许用于非交互的纯状态或角色徽章**（如 `管理员`、`已读完`），禁止用于筛选按钮组。
2. **PC / 平板端禁止非必要横向滚动条**
   - 主内容区的摘要卡片区（如书架「继续阅读」）应通过**限制条数（如 `<= 3`）+ 定宽自适应网格**完整展示，禁止在桌面端出现原生横向滚动条或末张卡片半截裁切；完整历史统一引导至二级详情页（如 `/stats`）。
3. **明暗主题与设计令牌**
   - 所有新增样式优先复用 `web/src/styles/tokens.css` 中的语义 CSS 变量（`--bg-*`、`--text-*`、`--border*`、`--accent*`、`--danger*`），禁止硬编码破坏深色模式的固定色值。

## 3. 多端导航与信息架构约束
1. **PC / 平板侧边栏**
   - 「收起 / 展开侧边栏」图标按钮固定放在**顶部品牌区右侧**；收起态切换为「Logo 在上、展开图标在下」纵向居中排布，**不要放到底部**。
2. **手机端采用国民级 App 范式（微信 / 微信读书风格）**
   - 底部固定 **4 个高频一级 Tab**（`书架 /`、`生词 /notebooks`、`复习 /review`、`我 /me`）。
   - 手机端一级顶栏保持极简（品牌标识 + 主题切换），**禁止在顶栏堆放无文字的业务入口图标**。
   - 所有次级功能统一收口到独立的 **「我」个人中心总控页（`/me`）** 分组列表中（不与设置表单混排）；进入次级页（`/favorites`、`/stats`、`/settings`、`/admin`）后，顶栏自动切换为 **`< 返回` + 居中页面标题**，且底部「我」Tab 保持选中高亮。
   - 强制改密态（`mustChangePassword = true`）下必须隐藏二级页返回按钮，禁止绕过改密守卫。
3. **双端入口对齐红线**
   - 凡在 PC 侧栏新增页面路由，**必须同步在手机端 `/me`（或一级 Tab）补齐入口并在 `AppShell.jsx` 的 `PHONE_SUBPAGE_TITLES` 注册标题**，严禁出现“PC 有入口、手机无入口”。
4. **手机端 & Pad 端横版 App UI 与原生套壳规划（唯一真源）**
   - 手机/Pad 横版儿童 UI 视觉参考、设计约束及极简 Kotlin WebView 套壳防露馅铁律统一沉淀在 [appui/README.md](appui/README.md)（含 [APP_ARCHITECTURE_AND_SHELL_SPEC.md](appui/APP_ARCHITECTURE_AND_SHELL_SPEC.md)、[DESIGN_GUIDELINES_AND_CONSTRAINTS.md](appui/DESIGN_GUIDELINES_AND_CONSTRAINTS.md) 及 `appui/references/` 13 张参考图）。后续开发手机端/Pad 端横版界面或 `android/` 原生壳时必须先完整阅读并严格遵循。

## 4. 前端工程与性能约束
1. **懒加载路由下的共享 CSS 归属**
   - 凡被 **2 个及以上页面复用**的样式类（弹窗、筛选器、卡片网格、设置按钮组等），必须放在全局样式表（`web/src/styles/pages.css` 或 `tokens.css`）。
   - **严禁将跨页共享样式留在单个懒加载页面的私有 CSS 中**（如 `Reader.css`、`Bookshelf.css`），防止直达其他子页时样式未加载。
2. **数据与缓存一致性**
   - 后端只读目录（`catalogCache.ts`）与鉴权缓存变更后必须保持对应失效路径；不要绕过参数化查询与安全回归用例（`server/tests/`）。

## 5. 验收与生产发布 SOP
1. **双端视觉验收**：涉及导航、布局或全局 CSS 的改动，必须用浏览器同时检查 **桌面视口（1440×900）** 与 **手机视口（390×844）**，并对改动页及次级子页做直达验证，确保控制台 **0 报错**。
2. **版本与镜像**：本项目以 Git Tag（`v0.x.y`）触发 `.github/workflows/release-docker.yml` 构建并推送 `ghcr.io/mrgolftech/englishbooks:<tag>`（`package.json` 的 `version` 不作为发布号）。
3. **无损升级生产节点（`yt` · `huiben.1616516.xyz`）**：
   - 升级前必须先对 `data/englishbooks.db` 执行 SQLite 在线 `backup()` 热备并备份 `docker-compose.yml`；
   - 先 `docker pull` 新镜像再更新 `docker-compose.yml` 并 `docker compose up -d`；
   - 升级后必须核验：容器 `healthy`、`PRAGMA integrity_check = ok`、`PRAGMA foreign_key_check = []`、核心业务表行数前后一致、本地与公网 `/` 及 `/api/health` 返回 `200`，并同步更新 `linux-vps-ops` 运维台账。
