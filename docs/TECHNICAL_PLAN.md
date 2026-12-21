# EnglishBooks 全栈绘本有声书平台技术方案

> 版本：v1.1（Phase 1–6 已全部实现并验收通过，已同步终态变更）  
> 目录：`E:\agent-space\2026-12\englishbooks`  
> 参考基线：内容源 `../FivePictureBooks`（6 套 438 册）｜工程底座 `../english`（React + Express + SQLite）

---

## 1. 项目目标与核心决策

### 1.1 建设目标
将现有的静态分级绘本有声书资源（`FivePictureBooks`）升级为一套具备**完整前后端分离架构、管理员受控账号体系、多端学习同步、手机/平板/电脑三端自适应阅读体验**的私有化有声书学习平台，最终以单端口同源服务交付（支持局域网多设备访问及 VPS 部署）。

### 1.2 已锁定的架构决策（ADR）
| 决策项 | 锁定方案 | 依据与取舍 |
|---|---|---|
| **数据库引擎** | `better-sqlite3`（WAL 模式 + 外键约束） | 相比 `english` 的 `sql.js` 整库导出落盘，并发读性能与写入稳定性提升一个量级，适合 Windows 本机与 Linux VPS 长期运行。 |
| **账号开放策略** | **仅管理员后台创建**（关闭公开自助注册） | 无 `/register` 公开注册页；由管理员在 `/admin` 后台创建账号、分配初始密码、重置密码、启用/停用账号及强制踢出设备。 |
| **媒体资源管理** | **精准筛选并归档至 `englishbooks/media/`** | 通过 ETL 脚本按 438 册真实引用清单拷贝纯成品文件，彻底剥离 `*.py` / `*.log` / `*.err` / `_qa/` / `study-*.json` 及未使用冗余图音，使 `englishbooks/` 完全独立可迁移。 |
| **部署模式** | 开发期前后端分离代理；生产期 Express 单端口托管 `web/dist` + `/api/*` + `/media/*` | 单端口同源无跨域问题，局域网平板/手机扫码或输 IP 即可直接访问，反代配置极简。 |

### 1.3 现有资源实测盘点基线（ETL 输入依据）
基于对 `FivePictureBooks` 的脚本实测，确认全部成品资产无一缺失：
- **绘本内容**：6 套共 **438 册**（总计约 4,300+ 页）：
  - `bird-kip`（72 册）、`sam-lucky`（74 册，60 册时间轴对齐，含 3 无声页）、`big-green-forest`（24 册，23 册对齐）、`peter-rabbit`（72 册，18 子系列）、`wacky-ricky`（100 册，86 册对齐，含 29 无声页）、`space-patrol`（96 册 = `collection.js` 54 册 + `extra-055-096.js` 42 册）。
- **精讲与双音轨**：
  - 旁白音轨：438 册（`SPACE_PATROL_TIMING` 318 + `LITTLEFOX_SPACE_PATROL.timing` 54 + `LITTLEFOX_SPACE_PATROL_EXTRA_TIMING` 42，总计 414 册带精确页时间轴，其余 24 册保持未对齐降级）。
  - 动画原声：`LITTLEFOX_ANIMATION_TRACKS` 全覆盖 438 册（含 `.mp3`、`.srt`、`timing`、`ends`、`captions`）。
  - 词句精讲：396 册完整覆盖（`SPACE_PATROL_LEARNING` 342 + `SP.learning` 54）；`space-patrol` 055–096（42 册）暂无精讲数据，阅读器需优雅降级。
- **离线词典与发音**：
  - `SPACE_PATROL_DICT`（2,473 词条）+ `LITTLEFOX_SPACE_PATROL.dictionary`（1,208 词条）+ `LITTLEFOX_WORD_REFERENCE`（3,084 词条 + 60 条语境释义补丁），清洗 `\r` 脏字符后统一入库。
  - 离线单词发音：`word-audio/`（2,591 文件）+ `space-patrol/word-audio/`（1,208 文件），另保留 `LITTLEFOX_WORD_CLIPS`（312 册页内词切片）与 `LITTLEFOX_WORD_CLIPS_GLOBAL`（2,153 全局词切片）作为发音兜底。
- **待归档纯成品媒体**：实测唯一引用文件 **10,135 个（0 缺失）**，总计 **1,631.1 MB**（相比源目录过滤掉约 1,575 个中间/冗余文件，节省约 90 MB）。

---

## 2. 系统总体架构与目录规划

### 2.1 分层架构
```mermaid
flowchart LR
  subgraph Clients["三端客户端（Web / PWA）"]
    M["手机端 <768px"]
    T["平板端 768-1199px"]
    D["电脑端 >=1200px"]
  end

  subgraph Server["Node.js + Express + TypeScript 单端口服务"]
    UI["Static SPA (web/dist)"]
    AUTH["Auth / RBAC / RateLimit"]
    API["REST API (/api/*)"]
    MEDIA["Media Range Server (/media/*)"]
  end

  subgraph Storage["本地持久化（完全自包含）"]
    DB[("SQLite WAL<br/>data/englishbooks.db")]
    FILES[("纯成品媒体库<br/>media/ (10,135 files)")]
  end

  Clients --> UI
  Clients --> AUTH --> API --> DB
  Clients --> MEDIA --> FILES
```

### 2.2 `englishbooks/` 目录结构
```text
englishbooks/
├── docs/
│   ├── TECHNICAL_PLAN.md       # 本文档：技术方案与阶段验收规范
│   └── API_CONTRACT.md         # 接口文档（Phase 2 产出）
├── scripts/
│   ├── archive-media.ts        # 成品媒体精准白名单归档与校验脚本
│   └── import-books.ts         # ETL：解析 FivePictureBooks JS 写入 SQLite
├── media/                      # 纯成品媒体目录（10,135 文件，不进 Git）
│   ├── bird-kip/               # images/ + audio/
│   ├── sam-lucky/              # images/ + audio/
│   ├── big-green-forest/       # images/ + audio/
│   ├── peter-rabbit/           # images/ + audio/
│   ├── wacky-ricky/            # images/ + audio/
│   ├── space-patrol/           # images/ + audio/ + word-audio/
│   ├── animation-audio/        # 438 册动画原声 mp3 + srt
│   └── word-audio/             # 2,591 个离线单词音频
├── data/                       # SQLite 数据库文件（不进 Git）
│   └── englishbooks.db
├── server/                     # Express + TS + better-sqlite3 后端
│   ├── src/
│   │   ├── config.ts
│   │   ├── app.ts
│   │   ├── index.ts
│   │   ├── db/                 # schema.ts, connection.ts, seed.ts
│   │   ├── middleware/         # auth.ts, requireAdmin.ts, rateLimit.ts, errorHandler.ts
│   │   ├── services/           # auth, book, dict, learning, admin
│   │   └── routes/             # auth, books, dict, user, admin, media
│   └── tests/                  # 隔离临时库自动化接口测试
└── web/                        # React 19 + React Router 7 + Vite 前端
    └── src/
        ├── api/                # 统一 fetch 客户端与 token 刷新/401 拦截
        ├── context/            # AuthContext, ThemeContext, PreferencesContext
        ├── layouts/            # AppShell（手机底栏 / 平板窄栏 / 电脑侧栏）
        ├── components/         # Reader 组件簇、WordLookupModal、Admin 表格等
        ├── hooks/              # useViewport, useBookAudioPlayer, useKeyboardShortcuts
        └── pages/              # Login, Bookshelf, Reader, Notebooks, Favorites, Review, Stats, Settings, Admin
```

---

## 3. 数据库设计（`better-sqlite3` + WAL）

### 3.1 连接与运行参数
- 启用 `PRAGMA journal_mode = WAL;`、`PRAGMA foreign_keys = ON;`、`PRAGMA synchronous = NORMAL;`、`PRAGMA busy_timeout = 5000;`。
- 写多表操作（如 ETL 导入、用户创建+审计日志、复习提交+状态更新）全部包裹在 `db.transaction(...)` 内保证原子性。

### 3.2 表结构总览

#### A. 内容与词典表（由 `import-books.ts` 幂等写入）
| 表名 | 主键 / 唯一键 | 核心字段与职责 |
|---|---|---|
| `series` | `slug` (PK) | `title`, `description`, `sort_order`, `book_count`, `cover_path`, `level_tag` |
| `books` | `id` (PK, 如 `bird-kip-001`) | `series_slug` (FK), `number`, `sort_order`, `title`, `mission`, `cover_path`, `printed_cover_path`, `front_path`, `back_path`, `cover_layout`, `dub_audio_path`, `dub_audio_source`, `anim_audio_path`, `anim_srt_path`, `page_count`, `has_dub_timing`, `has_anim_timing`, `has_learning` |
| `book_pages` | `(book_id, page_no)` | `book_id` (FK), `page_no`, `image_path`, `text_en`, `text_zh`, `dub_start`, `dub_end`, `anim_start`, `anim_end`, `is_silent`, `vocab_json`, `sentence_json` |
| `book_anim_captions` | `id` (AI) | `book_id` (FK), `seq`, `start_sec`, `end_sec`, `text`（保留原声字幕片段，供原声精听高亮） |
| `dict_entries` | `word` (PK, lowercase) | `head`, `ipa_json`, `zh_json`, `audio_path`, `audio_kind` (`youdao`\|`tts`\|`clip`), `clip_audio_path`, `clip_start`, `clip_end` |
| `dict_context_patches` | `(book_id, page_no, word)` | `phrase`, `zh`（完整保留 `LITTLEFOX_WORD_REFERENCE.patches` 的 60 条语境释义覆盖） |
| `book_word_clips` | `(book_id, page_no, word)` | `audio_path`, `start_sec`, `end_sec`（保留 312 册页内原声点词跟读切片） |

#### B. 用户、设备与审计表（管理员受控体系）
| 表名 | 主键 / 唯一键 | 核心字段与职责 |
|---|---|---|
| `users` | `id` (AI), `username` (UNIQUE) | `password_hash` (bcryptjs), `display_name`, `role` (`admin`\|`member`), `status` (`active`\|`disabled`), `token_version` (INT, 改密/停用/全局下线递增), `must_change_password` (BOOL), `created_by`, `last_login_at`, `created_at`, `updated_at` |
| `devices` | `id` (AI), `(user_id, device_id)` | `user_id` (FK), `device_id`, `device_name`, `device_type` (`phone`\|`tablet`\|`desktop`), `user_agent`, `ip_address`, `revoked_at`, `last_seen_at`, `created_at` |
| `admin_audit_logs` | `id` (AI) | `admin_id`, `action` (`create_user`\|`reset_pwd`\|`toggle_status`\|`kick_device`\|`reindex`), `target_user_id`, `detail_json`, `created_at` |

#### C. 多端同步学习闭环表（复用并增强 `english` 模型）
| 表名 | 主键 / 唯一键 | 核心字段与职责 |
|---|---|---|
| `user_preferences` | `user_id` (PK) | `theme` (`light`\|`dark`\|`system`), `layout_mode` (`auto`\|`single`\|`spread`), `caption_mode` (`bilingual`\|`en`\|`off`), `default_track` (`dub`\|`anim`), `playback_rate`, `auto_turn_page`, `cover_style` (`flat`\|`printed`), `updated_at` |
| `reading_progress` | `(user_id, book_id)` | `last_page`, `last_track`, `last_position_sec`, `completed`, `read_count`, `total_duration_sec`, `last_read_at` |
| `favorites` | `(user_id, book_id)` | `created_at`（收藏绘本） |
| `notebooks` | `id` (AI) | `user_id` (FK), `name`, `is_default`, `created_at`（默认生词本自动创建） |
| `notebook_items` | `(notebook_id, word)` | `word`, `ipa`, `zh`, `book_id`, `page_no`, `context_sentence`, `note`, `created_at` |
| `review_states` | `(user_id, word)` | `ease_factor`, `interval_days`, `repetitions`, `lapses`, `next_review_at`, `last_reviewed_at`（SM-2 轻量间隔复习） |
| `review_logs` | `id` (AI) | `user_id`, `word`, `rating` (`again`\|`hard`\|`good`\|`easy`), `reviewed_at` |

### 3.3 初始管理员初始化机制
- 首次启动或运行 `npm run seed` 时，读取 `.env` 中的 `ADMIN_USERNAME`（默认 `admin`）和 `ADMIN_PASSWORD`（未配置则随机生成强密码并在控制台仅打印一次），幂等写入首个 `role = 'admin'` 账号。
- 严禁删除或停用系统中最后一个活跃管理员（后端硬校验）。

---

## 4. API 契约与安全设计

### 4.1 认证、鉴权与安全策略
- **零公开注册**：不提供 `/api/auth/register` 接口，前端仅提供登录页与“请联系管理员开通账号”提示。
- **双层令牌校验**：JWT 载荷含 `{ sub: userId, role, tv: token_version, did: device_id }`；`requireAuth` 每次核对数据库 `users.status === 'active'`、`users.token_version === tv` 且对应 `devices.revoked_at IS NULL`，确保**停用账号、改密、踢出单台设备后目标端毫秒级失效（401）**。
- **限流与响应头**：`/api/auth/login` 单独配置严格速率限制（15 分钟 15 次/IP）；全局开启安全头（`X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN`、`Referrer-Policy`）。
- **媒体服务安全与性能**：`/media/*` 仅映射 `englishbooks/media/`，禁止路径穿越（`..`），强制启用 `Accept-Ranges: bytes` 支持 HTTP `206 Partial Content` 精准音频 seek，并附带 `Cache-Control: public, max-age=31536000, immutable`。

### 4.2 核心 API 分组
| 模块 | 关键端点 | 权限 | 说明 |
|---|---|---|---|
| **健康检查** | `GET /api/health` | 公开 | 返回服务状态、DB 册数、媒体目录可达状态 |
| **认证** | `POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`、`PUT /api/auth/password` | 公开/登录 | 登录登记设备；改密递增 `token_version` 并签发新 token |
| **内容与词典** | `GET /api/series`、`GET /api/books`、`GET /api/books/:id`、`GET /api/dict/:word` | 登录 | 书架分页轻载荷；单册详情按需返回（约 20–50 KB，替代原 4.5 MB 全量 JS） |
| **进度与偏好** | `GET/PUT /api/user/preferences`、`GET/PUT /api/user/progress/:bookId`、`GET /api/user/recent`、`GET /api/user/stats` | 登录 | 跨设备同步阅读页码、音轨、偏好与累计时长 |
| **收藏/生词/复习** | `GET/POST/DELETE /api/user/favorites/:bookId`、`GET/POST /api/user/notebooks`、`GET/POST/DELETE /api/user/notebooks/:id/items`、`GET /api/user/review/due`、`POST /api/user/review/submit` | 登录 | 完整复刻并增强 `english` 的生词与间隔复习闭环 |
| **设备管理** | `GET /api/user/devices`、`DELETE /api/user/devices/:deviceId` | 登录 | 用户自助查看并踢出个人旧设备 |
| **管理后台** | `GET /api/admin/overview`、`GET/POST /api/admin/users`、`PATCH /api/admin/users/:id`、`POST /api/admin/users/:id/reset-password`、`GET/DELETE /api/admin/users/:id/devices/:deviceId`、`GET /api/admin/audit-logs`、`GET /api/admin/content-health` | `admin` | 仅 `role === 'admin'` 可访问；所有写操作入 `admin_audit_logs` |

---

## 5. 三端适配与前端交互设计（手机 / 平板 / 电脑）

### 5.1 三档断点 + 方向感知矩阵
前端通过 `useViewport()` 实时感知视口宽度、横竖屏方向（`portrait` / `landscape`）及触控能力，严格使用 `100dvh` 与 `env(safe-area-inset-*)` 适配移动浏览器工具栏与刘海屏：

| 维度 | 手机端（`< 768px`） | 平板端（`768px – 1199px`） | 电脑端（`>= 1200px`） |
|---|---|---|---|
| **导航骨架** | 固定底部 Tab 栏（书架 / 生词 / 复习 / 我的；管理员多出管理入口），进阅读器自动隐藏 | 左侧 64px 精简图标栏（可点击展开），阅读器沉浸全屏 | 左侧可折叠侧栏（200px / 64px），阅读器全屏沉浸 |
| **书架网格** | 2 列卡片，顶部横向滚动系列胶囊 + 紧凑搜索条 | 竖屏 3 列、横屏 4–5 列，单行筛选栏（系列 / 进度 / 搜索） | 5–6 列自适应网格，带“继续阅读”横向快捷栏 |
| **阅读器画面** | 竖屏：**上图下字幕**（单页）；横屏：**左图右字幕**紧凑双栏；左右滑动翻页，触控按钮 ≥ 44×44px | **核心优势场景**：竖屏单页大图；**横屏默认双页对开（Spread）**，词句精讲与查词用侧抽屉/底部弹出，不遮挡对开绘本 | 单页/双页一键切换；宽屏支持常驻右侧「词句精讲栏」；全套键盘快捷键（`←/→`、`Space`、`R`、`1/2/3`、`S`） |
| **管理后台** | 卡片列表式用户管理，操作收进底部弹窗 | 双栏布局 + 横向可滚表格 | 完整数据表格 + 概览指标卡 + 侧抽屉详情 |

### 5.2 绘本阅读器 React 化拆解（100% 保留 `reader.js` 精华）
将原 518 KB 单体 `reader.js` 拆分为高内聚组件与 Hook：
- `useBookAudioPlayer`：统一调度双音轨（纯旁白 `dub` / 动画原声 `anim`）、按页起止时间戳精确 seek、自动翻页与单页停播切换、0.75×–1.25× 语速控制；对**未对齐册数（24 册）**与**无声页（32 页）**严格降级（禁止误触发自动翻页或播放错位页）。
- `BookStage`：完整呈现封面（支持 Space Patrol 17:12 印刷封面与平铺封面切换）、扉页、正文单页/双页对开、封底；图片 `object-fit: contain` 绝不裁切，并做前后 1 页预加载。
- `InteractiveCaption`：支持双语 / 仅英文 / 隐藏字幕三态；英文正文自动分词，点击任意单词弹出 `WordLookupPopover`，优先命中 `dict_context_patches`（语境补丁）→ `dict_entries`（音标+中文+离线美音）→ `book_word_clips`（原声切词兜底），并支持**一键加入生词本**（自动带入当前册号、页码与原句）。
- `StudyPanel`：展示逐页中文精译、重点词汇与句型解析；对 `space-patrol` 055–096 无精讲数据的 42 册自动展示友好降级提示，不报错不空屏。

---

## 6. 分阶段开发计划与逐阶段验收门禁

> **推进纪律**：共分 **6 个阶段**。每完成一个阶段，必须完成该阶段全部自动化检查与（自 Phase 3 起的）**Magpie Browser 实机视觉 + 数据流验收**，确认零阻塞项后再推进下一阶段。

### Phase 1：工程骨架、纯成品媒体精准归档与 ETL 入库
- **开发任务**：
  1. 初始化 `englishbooks/server`（TS + Express + `better-sqlite3`）、`englishbooks/web`（Vite + React 19 + React Router 7）与根级脚本及 `.gitignore`。
  2. 实现 `scripts/archive-media.ts`：从 `FivePictureBooks` 6 个 JS 数据源解析全量引用路径，按白名单幂等拷贝至 `englishbooks/media/`（支持断点跳过已校验文件），剔除全部制作期文件，输出归档清单与校验报告。
  3. 实现 `server/src/db/schema.ts`、`connection.ts`、`seed.ts` 与 `scripts/import-books.ts`：清洗 `\r` 脏字符，导入 6 套 438 册绘本、逐页文本/时间轴/精讲、原声字幕、词典、语境补丁与页内词切片。
- **阶段验收流程**：
  1. **媒体归档校验**：执行归档脚本，确认 `englishbooks/media/` 文件数 = **10,135**，缺失 = **0**，且不包含任何 `.py` / `.log` / `.err` / `.json` / `.js` / `_qa` 文件。
  2. **数据库完整性校验**：执行 SQL 验收脚本，核验 `series = 6`、`books = 438`、`book_pages > 4000`、`dict_entries >= 3000`、`dict_context_patches = 60`、0 条含 `\r` 脏词条、每条数据库媒体路径在 `englishbooks/media/` 100% 物理存在。
  3. **初始管理员校验**：执行 `seed`，确认管理员账号幂等创建成功。

### Phase 2：后端核心 API、认证鉴权与媒体流服务
- **开发任务**：
  1. 搭建 Express 应用：安全头、CORS、请求日志、统一错误处理、登录限流、`requireAuth`（校验 JWT + `token_version` + `devices.revoked_at`）、`requireAdmin`。
  2. 实现全部 REST 路由：`auth`、`books`/`series`、`dict`、`user`（偏好/进度/收藏/生词本/SM-2 复习/统计/设备）、`admin`（用户管理/重置密码/启停/设备强踢/审计日志/内容健康）及 `/media/*` 静态 Range 服务。
  3. 产出 `docs/API_CONTRACT.md` 与 `server/tests/*.test.ts` 自动化集成测试套件（使用隔离临时 SQLite 库）。
- **阶段验收流程**：
  1. **静态检查**：`npm --prefix server run typecheck` 与 `build` 0 错误通过。
  2. **自动化接口测试**：运行 `npm --prefix server run test:api`，覆盖：无公开注册接口（404）、非管理员访问 `/api/admin/*` 返回 403、管理员创建/停用/改密/踢设备后旧 JWT 立即 401、最后一个管理员防自杀保护、词典查词与语境补丁优先命中、SM-2 复习状态递进、`/media/*` 路径穿越拦截（403/400）与 `Range: bytes=0-1023` 返回 `206 Partial Content`。
  3. **载荷体积抽检**：验证 `GET /api/series` < 10 KB、`GET /api/books?page=1&limit=24` < 30 KB、`GET /api/books/bird-kip-001` < 60 KB。

### Phase 3：前端三端响应式壳子、登录链路与书架系统
- **开发任务**：
  1. 搭建前端基础层：全局设计令牌（浅色/深色主题、三端字体与间距变量）、`apiClient`（自动注入 JWT、401 自动登出回登录页）、`AuthContext`、`ThemeContext`、`useViewport`。
  2. 实现 `AppShell` 三端导航（手机底栏 / 平板 64px 窄栏 / 电脑可折叠侧栏）、`Login` 页（仅登录，无注册入口，支持强制改密引导）、`Bookshelf` 书架页（继续阅读、系列筛选、已读/未读/收藏筛选、关键词搜索、分页加载、封面与阅读进度条）。
- **阶段验收流程**：
  1. **构建检查**：`npm --prefix web run build` 与 lint 通过。
  2. **Magpie Browser 实机验收**（启动本地前后端服务）：
     - **数据流验收**：登录管理员账号 → 检查 `console(level="network")` 确认 `POST /api/auth/login`、`GET /api/series`、`GET /api/books` 全 200，无大体积 JS 包、无 4xx/5xx；刷新页面确认登录态与筛选不丢失；`console(level="errors")` 为 0。
     - **三端视觉验收**：使用 `magpie-browser` 的 `screenshot` 分别在 **手机 `390x844 (mobile:true)`**、**平板竖 `768x1024`**、**平板横 `1024x768`**、**电脑 `1440x900`** 实机截图，逐张人工+AI 审图确认：导航栏形态正确、书架列数符合预期（2 / 3 / 4–5 / 5–6 列）、封面无变形无裂图、无横向滚动条溢出、深浅色主题切换正常。

### Phase 4：核心绘本阅读器 React 化与全特性对齐
- **开发任务**：
  1. 实现 `Reader` 页面与完整组件簇：`useBookAudioPlayer`、`BookStage`、`InteractiveCaption`、`WordLookupPopover`、`StudyPanel`、`ReaderSettingsModal`、`useKeyboardShortcuts`。
  2. 完整对齐原阅读器关键场景：双音轨无缝切换、按页 seek、自动翻页/单页停播、语速调节、无对齐册数与无声页降级、Space Patrol 17:12 印刷封面切换、Space Patrol 055–096 无精讲优雅降级、点词查词+语境补丁+离线美音播放+一键加入生词本。
  3. 接入阅读进度自动上报（防抖写入 `PUT /api/user/progress/:bookId`）与阅读偏好同步（`PUT /api/user/preferences`）。
- **阶段验收流程**：
  1. **代表性样本全覆盖实测（Magpie Browser）**：
     - `bird-kip-001`（标准对齐双音轨 + 完整精讲 + 页内词切片）：验证播放、自动翻页、切换动画原声、点词弹音标与播音、一键加入生词本。
     - `bird-kip-002` 第 3 页（语境补丁 `having`）：验证点词优先展示语境短语释义而非泛义。
     - `sam-lucky` 未对齐册 & 无声页：验证不误自动翻页、无声页给出清晰提示且不卡死。
     - `space-patrol-001` & `space-patrol-055`：验证印刷封面/平铺封面切换正常，055 册无精讲时不报错。
  2. **数据流验收**：检查 `console(level="network")`，确认音频请求为 `200`/`206`，翻页后触发 `PUT /api/user/progress/:bookId` 返回 200，刷新阅读器自动定位到上次页码与偏好设置；`console(level="errors")` 为 0。
  3. **三端视觉验收（Magpie Browser 4 视口截图）**：重点核验手机竖屏（上图下字幕无遮挡）、平板竖屏（单页大图）、**平板横屏（双页对开 Spread 完整无裁切 + 侧抽屉精讲）**、电脑端（双页/单页 + 常驻精讲侧栏）。

### Phase 5：学习闭环页面与管理员后台（`/admin`）
- **开发任务**：
  1. 完成学习闭环页面：`Favorites`（收藏绘本）、`Notebooks` & `NotebookDetail`（生词本管理、按来源绘本跳转回看、离线发音）、`Review`（SM-2 间隔复习卡片 + 四档反馈）、`Stats`（阅读册数、听读时长、连续打卡、掌握词汇统计）、`Settings`（个人资料、改密、主题、我的设备管理）。
  2. 完成 `/admin` 管理后台（受前端路由守卫 + 后端 `requireAdmin` 双重保护）：
     - 系统概览看板（用户总数/活跃数、绘本总览、阅读统计）；
     - 用户管理（搜索/筛选、新建用户并生成初始密码、编辑角色/昵称、启用/停用、重置密码、查看并强踢该用户设备）；
     - 审计日志与内容健康检查（展示媒体文件数与 DB 完整性状态）。
- **阶段验收流程**：
  1. **端到端权限与多账号闭环实测（Magpie Browser）**：
     - 管理员在 `/admin` 创建测试成员账号 `member_qa` → 记录审计日志；
     - 新开会话或登出后用 `member_qa` 登录 → 验证访问 `/admin` 被拒（无入口且直访跳转/403）；
     - `member_qa` 阅读绘本、收藏、加生词、完成一次 SM-2 复习 → 检查统计页与数据库落盘一致；
     - 切回管理员账号对 `member_qa` 执行「停用账号 / 踢出设备」→ 用原 `member_qa` token 调 API 立即返回 401。
  2. **三端视觉验收**：对学习中心（生词本/复习/统计）与 `/admin` 后台在 4 视口执行 Magpie Browser 截图审查，确认手机端表格转卡片无溢出、弹窗按钮触控区充足、0 控制台错误。

### Phase 6：生产单端口打包、安全加固与全链路终验
- **开发任务**：
  1. 配置 Express 生产模式托管 `web/dist` 及 SPA fallback（排除 `/api/*` 与 `/media/*`），编写一键构建与启停脚本、`.env.example` 与 `README.md`（含局域网与 VPS 反代部署指南，强调透传 `Range` 头）。
  2. 清理调试日志、补齐前端空态/加载态/断网重试提示、做一轮完整依赖与安全检查。
- **阶段验收流程**：
  1. **全量自动化回归**：后端 `typecheck` + `build` + `test:api` 全绿；前端 `build` + `lint` 全绿。
  2. **生产单端口实机终验（Magpie Browser）**：仅启动单个生产端口（如 `http://127.0.0.1:4100`），不启 Vite dev server，完整走查「登录 → 书架 → 阅读器（双音轨+点词+生词）→ 复习 → 统计 → 管理后台 → 退出」全链路，执行最终 4 视口视觉截图验收与响应头（`Cache-Control`、`Accept-Ranges`、安全头）检查。

---

## 7. Magpie Browser 统一实机验收规程（SOP）

自 Phase 3 起，每个阶段交付前必须执行以下标准化实机验收，**不得仅凭构建通过或单元测试替代页面验收**：

1. **连接与打开**：启动本地服务后，调用 `magpie-browser` 的 `tab_new` 在后台 Magpie 标签组打开目标 URL（不打扰用户当前标签页）。
2. **标准 4 视口截图矩阵**（通过 `screenshot` 的 `width`/`height`/`mobile`/`scale` 参数逐一采样并人工审图）：
   - 手机端：`width: 390, height: 844, mobile: true, scale: 2`
   - 平板竖屏：`width: 768, height: 1024, scale: 2`
   - 平板横屏：`width: 1024, height: 768, scale: 2`
   - 电脑端：`width: 1440, height: 900, scale: 1`
3. **视觉检查红线**（任一项不达标即打回修复并复验）：
   - 无水平滚动溢出（`evaluate` 校验 `document.documentElement.scrollWidth <= window.innerWidth`）；
   - 绘本插图完整呈现不被裁切、无裂图（`img.complete && img.naturalWidth > 0`）；
   - 顶部/底部/侧边控件不遮挡绘本主画面与字幕；
   - 手机/平板核心按钮点击区域不小于 44×44px，深浅色主题文字对比度清晰。
4. **数据流与运行时检查红线**：
   - `console(level="errors")`：页面加载与完整交互期间 **0 条 JS 报错 / 0 条 React Warning 级异常**；
   - `console(level="network")`：业务 API 全部 200/201/204、媒体音频支持 200/206、无意外 404/500、无重复风暴请求；
   - 持久化校验：关键写入操作（阅读进度、偏好、收藏、生词、管理员改用户状态）后执行 `reload`，确认界面状态从后端真实还原。

---

## 8. 风险点与缓解措施

| 风险点 | 潜在影响 | 缓解措施 |
|---|---|---|
| Node 24 下 `better-sqlite3` 原生绑定编译 | `npm install` 若无预编译包可能触发 `node-gyp` 失败 | Phase 1 优先验证 `better-sqlite3` 最新版（带 Node 24 prebuild）安装与运行；如本机缺编译工具链则第一时间定位解决，绝不静默降级。 |
| 1.63 GB 成品媒体归档耗时与重复拷贝 | 误重复拷贝造成磁盘 IO 浪费 | `archive-media.ts` 按目标路径 + 文件大小/mtime 做幂等增量校验，已归档文件秒级跳过，并生成归档清单报告。 |
| 移动端浏览器音频自动播放限制（iOS Safari / Chrome） | 未经用户手势触发 `audio.play()` 会抛 `NotAllowedError` | 阅读器默认不自动开播，由用户点击播放按钮触发首次音频上下文；自动翻页复用同一个 `<audio>` 实例连续播放，捕获 `NotAllowedError` 优雅提示而非崩溃。 |
| 42 册 `Space Patrol` 055–096 缺失精讲、24 册缺失精确页对齐 | 若前端强假设字段非空会导致白屏或乱翻页 | 数据库显式存储 `has_dub_timing`、`has_anim_timing`、`has_learning` 与 `is_silent` 布尔标志，前端与阅读器按能力位驱动渲染。 |

---

## 9. 终态落地变更记录与实测基线（v1.1 · Phase 1–6 完成态）

相比 v1.0 初始设计，开发与真机实测阶段落地并固化了以下优化项（均为当前代码真源）：

1. **实际入库数据终态**（`data/englishbooks.db`，约 `6.2 MB`）：
   - `series=6`、`books=438`、`book_pages=4,345`（其中 `is_silent=1` 共 `32` 页）、`book_anim_captions=11,245`、`dict_entries=3,307`（0 条 `\r` 脏字符）、`dict_context_patches=60`、`book_word_clips=27,267`。
   - `media/` 归档纯成品文件 `10,135` 个（`1,631.1 MB`，0 缺失，0 制作期杂文件）。
2. **手机横屏精准判定与阅读器沉浸全屏**：
   - `useViewport()` 升级为结合短边判定（`isPhone = width < 768 || Math.min(width, height) < 540`），避免 `844×390` 等现代全面屏手机横屏被误判为平板；手机横屏采用「左图 52% + 右字幕 48%」并压缩顶底栏。
   - 阅读器新增双层全屏按钮（快捷键 `F` / `Esc`）：安卓/平板/电脑调用原生 Fullscreen API，iOS Safari 等不支持原生全屏的浏览器自动进入沉浸全屏（隐藏顶栏、放大画幅、右上角悬浮退出按钮）。
3. **中英文台词排版精细化**：
   - 自动合并原文双换行 `\n\n` 为紧凑段落并清理软连字符 `\u00ad`；英文台词使用西文优先字体栈 `--font-en` 修复弯引号/撇号全角发胖；中文全角左标点开头施加 `-0.45em` 光学悬挂，实现中英像素级左对齐。
4. **生产单端口缓存与安全加固**：
   - SPA 静态托管分离缓存策略：`index.html` 与 fallback 为 `no-cache`，`/assets/*` 与 `/media/*` 为 `public, max-age=31536000, immutable`。
   - 补齐 `Permissions-Policy` 与 `X-Permitted-Cross-Domain-Policies` 安全头，提供跨平台启动脚本 `scripts/start-prod.mjs` 与全量回归命令 `npm run verify:all`。
   - 完整 39 端点契约见 [API_CONTRACT.md](./API_CONTRACT.md)，本机服务、测试账号、白盒审计地图与黑盒漏洞扫描用例见 [TESTING_AND_SECURITY.md](./TESTING_AND_SECURITY.md)。
