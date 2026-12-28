# EnglishBooks 启蒙课程中心技术与页面架构方案

> 版本：v1.0（Phase C1–C3 已全部开发完成并通过自动化与多端实机验收）  
> **前端演进注记（2026-12-28）**：本文档中的后端双库架构（`englishbooks.db` + `courses.db`）、API 设计与媒体容灾方案继续有效；前端 UI 架构已于 v2.0 收口为「唯一横屏主端 + 独立 `/admin`」，并将原「精讲绘本馆」统一更名为「动画精讲」，最新前端规范请以 [UI_DESIGN_SYSTEM_V2.md](../appui/UI_DESIGN_SYSTEM_V2.md) 与 [AGENTS.md](../AGENTS.md) 为准。  
> 适用项目：`E:\agent-space\2026-12\englishbooks`（`趣听绘本 · LittleRead`）  
> 数据源：`F:\袋鼠培优\data-export`（方案 A1 统一书仓；本阶段首批接入 `preschool` 学龄前 129 本 / 5,297 课，底层结构原生兼容后续扩展 `curated` 2–12 岁 330 本）  
> 关联文档：[TECHNICAL_PLAN.md](./TECHNICAL_PLAN.md) · [AGENTS.md](../AGENTS.md)

---

## 1. 项目定位与已锁定架构决策（ADR）

### 1.1 双馆并行定位：精讲绘本馆 × 启蒙课程中心
| 馆藏模块 | 内容来源与体量 | 核心优势 | 页面入口定位 |
|---|---|---|---|
| **精讲绘本馆（保留）** | 原 `FivePictureBooks` 6 套 438 册（本地 1.6 GB 媒体） | 人工级精准中文翻译、豆包纯旁白 + 原声双轨、逐页词汇/句型精讲、60 条语境补丁、100% 本地自有 | 精品精读馆（零改动保留现有路由、数据库与用户记录） |
| **启蒙课程中心（新增）** | `data-export` 学龄前 `preschool` 129 本 / 5,297 课（未来可一键扩至 333 本 / 20,823 课） | 儿歌熏听、原版动画、海尼曼/RAZ/牛津树分级点读、自然拼读体系、去人声配音、19.1 万词库、2,179 课离线测验 | 日常体系化英语启蒙主入口（按 6 大板块 × 系列合集组织） |

**重合集双向联动**：经核查，原 6 套自制绘本在 `preschool` 中仅 **`The Big Green Forest`（24 册）** 与 `Little Fox 1` 第 9 章重合（其余 5 套 414 册在 `curated S3` 的 `Little Fox 2` 中）。通过轻量关联字段 `linked_book_id`，两边可一键互跳（课程页点「精讲精读」进自制阅读器，精讲页点「原版动画 / 测验」进对应课时），同时完全共享账号、生词本、SM-2 复习与学习统计。

### 1.2 已锁定架构决策（ADR）
| 决策项 | 锁定方案 | 依据与边界 |
|---|---|---|
| **一级板块划分** | **6 大核心板块**（儿歌磨耳朵 / 启蒙动画 / 分级绘本 / 自然拼读 / 趣味配音 / 原版主课） | 将儿歌熏听与动画剧集分离、将分散在 `p1`/`p4` 的 208 课配音合并、将大班过渡绘本归入分级绘本，129 本 100% 穷尽且未来承接 `curated` 无需重构。 |
| **板块内呈现形态** | **系列合集卡**（6 大板块下聚合为 28 个大 IP 合集卡） | 消除 Vooks（10 辑）/ English Sing Sing（6 辑）等碎片感，同时平衡 Little Fox 1（502 课）等巨无霸合集的视觉权重；单书型大 IP 点击合集卡可直达章节课时页。 |
| **首批导入范围** | **先导入 `preschool` 129 本 / 5,297 课** | 原始 JSON+SRT 仅 170.8 MB，构建后的 `courses.db` 仅 ~60–90 MB，便于打磨体验与轻量同步至 `yt` VPS；表结构原生带 `dataset_view` 字段，后续扩展 330 本零改表。 |
| **数据存储分层** | **独立只读分库 `data/courses.db` + SQLite FTS5** | 不污染现有 `englishbooks.db` 热备与回归基线，避免 `catalogCache.ts` 内存膨胀；全文搜索走 FTS5，单课详情与测验按需懒加载。 |
| **媒体交付与容灾** | **默认直连 CDN + 本机 454 GB 本地备份一键热切换** | VPS 零大磁盘与视频流量压力；管理后台支持 `cdn` / `local` / `hybrid` 即时切换，本机/家庭 NAS 可 100% 离线运行。 |
| **多端导航红线** | **PC 侧栏新增「启蒙课程」；手机底栏严守 4 Tab** | 手机底栏调整为 `课程` / `精讲` / `词汇（生词本\|复习）` / `我`，全站交互筛选统一 `--radius-sm`（`8–10px`），PC 摘要区 `<= 3` 卡禁横向滚动条。 |

---

## 2. 学龄前 6 大板块与 28 个系列合集映射全表

> **校核基准**：全部 **129 本 / 5,297 课** 精确落位，0 遗漏、0 重复。导出源中的 `age_tracks`（`3-4岁` / `4-5岁` / `5-6岁`）与 `role`（`核心` / `选配`）保留为顶部正交筛选维度，不破坏板块主骨架。

### 2.1 板块总览与「每日 30 分钟四闭环」正交映射
```mermaid
flowchart LR
  subgraph Guide["顶部可选引导层（正交筛选，不拆散板块）"]
    AGE["年龄筛选：3-4岁 / 4-5岁 / 5-6岁 + 核心/选配"]
    LOOP["每日30min闭环：听10m → 看10m → 读10m → 拼/说5m"]
  end

  subgraph Sections["启蒙课程 · 6 大一级板块（129 本 / 5,297 课 · 28 合集）"]
    S1["1. 儿歌磨耳朵<br/>9本 · 514课 · 4合集"]
    S2["2. 启蒙动画<br/>10本 · 931课 · 5合集"]
    S3["3. 分级绘本<br/>44本 · 1,659课 · 8合集"]
    S4["4. 自然拼读<br/>37本 · 1,208课 · 5合集"]
    S5["5. 趣味配音<br/>23本 · 210课 · 4合集"]
    S6["6. 原版主课<br/>6本 · 775课 · 2合集"]
  end

  LOOP -.听10m.-> S1
  LOOP -.看10m.-> S2
  LOOP -.读10m.-> S3
  LOOP -.拼5m.-> S4
  LOOP -.说5m.-> S5
  AGE --> Sections
```

### 2.2 6 大板块 × 28 个系列合集精确清单

> 点击规则：若合集仅含 **1 本**教材（标记 `直达章节`），点击合集卡直接跳 `/courses/:mediaId` 章节页；若含 **>=2 本**，先跳 `/courses/collection/:slug` 选择具体级别/分册，减少无效层级。

| 板块 (`section_slug`) | 合集 `slug` | 合集名称 | 角色 | 适用年龄 | 本数 / 课时 | 主导形态 & 点击跳转 |
|---|---|---|---|---|---:|---|
| **1. 儿歌磨耳朵**<br>`songs` (9本/514课) | `sss` | Super Simple Songs | 核心 | 3-4, 4-5岁 | 1 / 270 | 视频+音频绘本 · **直达章节** |
| | `pinkfong` | 碰碰狐 Pinkfong 主题包 | 选配 | 3-4, 4-5岁 | 5 / 177 | 纯视频连播 |
| | `sing-along` | Sing Along 彩虹兔 1–2 辑 | 核心 | 3-4, 4-5岁 | 2 / 48 | 视频+点读绘本 |
| | `childs-play` | Child's Play 洞洞韵文 | 核心 | 3-4, 4-5岁 | 1 / 19 | 有声绘本 · **直达章节** |
| **2. 启蒙动画**<br>`animations` (10本/931课) | `peppa-pig` | Peppa Pig 小猪佩奇 S1–S4 | 核心 | 4-5, 5-6岁 | 4 / 209 | 视频+点读+词卡 |
| | `yakka-dee-anim` | Yakka Dee 字幕动画 S1–S3 | 核心 | 3-4, 4-5岁 | 3 / 60 | 纯视频连播 |
| | `maisy` | 小鼠波波 Maisy | 核心 | 3-4, 4-5岁 | 1 / 106 | 视频+音频绘本 · **直达章节** |
| | `penelope` | 蓝色小考拉 Penelope | 核心 | 3-4, 4-5岁 | 1 / 54 | 视频+点读+词卡 · **直达章节** |
| | `little-fox-1` | Little Fox 1（12 套连载） | 核心 | 4-5, 5-6岁 | 1 / 502 | 全能+测验+精讲联动 · **直达章节** |
| **3. 分级绘本**<br>`readers` (44本/1,659课) | `heinemann` | 海尼曼 Heinemann GK–G1 | 核心 | 3-6岁全段 | 2 / 180 | 点读+词卡+测验（开口核心） |
| | `raz` | RAZ 分级阅读 aa–E | 核心 | 3-6岁全段 | 6 / 595 | 点读+词卡+测验（主线核心） |
| | `oxford-tree` | 牛津阅读树蓝标 1–3 级含 DD | 核心 | 4-5, 5-6岁 | 9 / 192 | 点读+词卡+测验（故事主线） |
| | `red-rocket` | 红火箭 Foundation–Early 1 | 选配 | 3-6岁全段 | 7 / 175 | 点读+词卡+测验 |
| | `first-little-readers` | 学乐小薄本 A–D | 核心 | 3-4, 4-5岁 | 4 / 100 | 点读+词卡 |
| | `classic-booklists` | 廖彩杏前 23 周 & 吴敏兰书单 | 核心 | 3-4, 4-5岁 | 5 / 74 | 视听+点读+词卡+测验 |
| | `preschool-science` | 低龄实景科普（学乐+国地） | 核心 | 4-5, 5-6岁 | 5 / 88 | 点读+词卡 |
| | `bridge-readers` | 大班过渡包（ICR/兰登/小猪小象） | 核心 | 5-6岁 | 6 / 255 | 点读/视听+词卡+测验 |
| **4. 自然拼读**<br>`phonics` (37本/1,208课) | `phonics-anim` | Step 1 字母积木 & 跳跳蛙 | 核心 | 4-5, 5-6岁 | 5 / 107 | 纯视频启蒙 |
| | `oxford-phonics` | Step 2 牛津自然拼读 L1–L5 | 核心 | 4-5, 5-6岁 | 7 / 290 | 视听+点读+词卡+测验（主推） |
| | `phonics-kids` | Step 2 蒲公英唱跳拼读 1A–3B | 选配 | 3-4, 4-5岁 | 6 / 253 | 视听+点读+测验（低龄） |
| | `decodable-readers` | Step 3 解码三件套（ORT/学乐/丽声） | 核心 | 5-6岁 | 11 / 196 | 点读解码绘本 |
| | `sight-words` | Step 4 高频词双组合 | 核心 | 4-5, 5-6岁 | 8 / 362 | 视听+点读+测验 |
| **5. 趣味配音**<br>`dubbing` (23本/210课) | `yakka-dee-dub` | Yakka Dee 开口配音 1–3 | 核心 | 3-4, 4-5岁 | 3 / 59 | 视频+去人声伴奏+分句轴 |
| | `bluey-dub` | 布鲁伊 Bluey 亲子配音 | 核心 | 4-5, 5-6岁 | 4 / 14 | 视频+去人声伴奏+分句轴 |
| | `vooks-dub` | Vooks 动态绘本配音（10 辑） | 核心 | 4-5, 5-6岁 | 10 / 101 | 视频+去人声伴奏+分句轴 |
| | `english-sing-sing-dub` | English Sing Sing 情景配音 | 核心 | 4-5, 5-6岁 | 6 / 36 | 视频+去人声伴奏+分句轴 |
| **6. 原版主课**<br>`textbooks` (6本/775课) | `super-safari` | 剑桥 Super Safari 1–3 | 选配 | 4-5, 5-6岁 | 3 / 291 | 单元课本（视频+点读+练习页） |
| | `show-and-tell` | 牛津 Show and Tell 1–3 二版 | 选配 | 4-5, 5-6岁 | 3 / 484 | 单元课本（视频+点读+练习页） |

> **未来接入 `curated`（2–12 岁 330 本）的零重构路径**：上述 6 个 `section_slug` 保持不变，新增 `dataset_view = 'curated'`（或 `stage_id`）归属即可把 `RAZ F–Z2`、`牛津树 4–9`、`初章书 43 本`、`Little Fox L2–L9`、`Kid's Box / Power Up / Oxford Discover` 全部顺阶挂入对应板块。

---

## 3. 数据库与存储架构设计

### 3.1 分库策略：`data/englishbooks.db`（读写主库）+ `data/courses.db`（只读课程库）
- **为什么分库**：
  1. 原有 `englishbooks.db`（含用户、设备、生词本、SM-2、438 册精讲绘本）保持小巧，热备与升级零风险；
  2. `courses.db` 由离线 ETL 脚本 `scripts/import-courses.ts` 幂等生成（首批 `preschool` 129 本预计 **~60–90 MB**），线上以 `readonly: true` 模式打开，可单独通过 `rsync`/卷挂载更新到 `yt` VPS；
  3. 严禁把 5,297（及未来 20,823）课文本全量载入 Node.js 内存；所有列表筛选走 SQL 索引，全文检索走 SQLite **FTS5**。

### 3.2 `data/courses.db` 表结构（原生兼容 `preschool` 与未来 `curated`）
| 表名 | 主键 / 索引 | 核心字段与职责 |
|---|---|---|
| `course_sections` | `slug` (PK) | `title`, `subtitle`, `icon`, `loop_tag` (`listen`\|`watch`\|`read`\|`phonics`\|`speak`\|`course`), `sort_order`, `book_count`, `lesson_count` |
| `course_collections` | `slug` (PK) | `section_slug` (FK), `dataset_view` (`preschool`\|`curated`), `title`, `subtitle`, `role` (`core`\|`optional`), `age_tracks_json`, `skills_json`, `step_label`（如 `Step 1`）, `cover_local`, `cover_cdn`, `book_count`, `lesson_count`, `single_media_id`（单书直达时非空）, `sort_order` |
| `course_books` | `media_id` (PK) | `collection_slug` (FK), `section_slug`, `dataset_view`, `phase_id`, `stage_id`, `title`, `skills_json`, `promo_highlight`, `daily_usage`, `cover_local`, `cover_cdn`, `chapter_count`, `lesson_count`, `video_count`, `audio_count`, `point_read_count`, `dubbing_count`, `word_count`, `exam_count`, `sort_order` |
| `course_chapters` | `(media_id, chapter_id)` | `seq`, `title`, `lesson_count`, `linked_series_slug`（如 `Little Fox 1` 第 9 章关联 `big-green-forest`） |
| `course_lessons` | `lesson_id` (PK) | `media_id`, `chapter_id`, `seq`, `title`, `book_type`, `audio_sec`, `video_sec`, `snapshot_local`, `snapshot_cdn`, `audio_local`, `audio_cdn`, `video_local`, `video_cdn`, `bg_audio_local`, `bg_audio_cdn`, `has_video`, `has_audio`, `has_bg_audio`, `has_pages`, `has_point_reads`, `has_srt`, `has_exam`, `page_count`, `word_count`, `exam_question_count`, `linked_book_id`（关联自制精讲书 ID，如 `big-green-forest-001`） |
| `course_lesson_payloads` | `lesson_id` (PK) | `pages_json`（页图双路径 + 中英句 + 切页起止秒 + `point_reads[]` 归一化坐标）, `srt_json`（解析好的双语时间轴数组）, `dubbing_json`（分句配音轴）, `words_json`（本课词表及音标/例句/音素/图音双路径） |
| `course_exams` | `lesson_id` (PK) | `exam_code`, `title`, `question_count`, `extra_count`, `primary_json`（含规范化题型与 `media_map`）, `extra_json` |
| `course_words_dict` | `word` (PK, lowercase) | `head`, `phonetic`, `chinese`, `sample`, `sample_cn`, `phonics_json`, `audio_local`, `audio_cdn`, `sample_audio_local`, `sample_audio_cdn`, `picture_local`, `picture_cdn`（去重共享词库，作查词兜底） |
| `course_search_fts` | FTS5 虚表 | `lesson_id`, `media_id`, `collection_slug`, `book_title`, `lesson_title`, `text_content`（毫秒级搜课程名、课时名与中英台词） |

### 3.3 `data/englishbooks.db` 增量表与兼容扩展
| 变更对象 | 字段 / 约束 | 用途 |
|---|---|---|
| `system_settings`（新表） | `key` (PK), `value_json`, `updated_by`, `updated_at` | 持久化运行期配置，如 `course_media_mode`（`cdn`\|`local`\|`hybrid`） |
| `course_progress`（新表） | `(user_id, lesson_id)` PK；索引 `(user_id, last_studied_at DESC)` & `(user_id, media_id)` | 记录 `media_id`, `collection_slug`, `last_mode` (`read`\|`video`\|`dub`\|`exam`), `last_page`, `last_position_sec`, `completed`, `study_count`, `total_duration_sec`, `best_exam_score`, `last_exam_at`, `last_studied_at` |
| `course_favorites`（新表） | `(user_id, target_type, target_id)` PK | 支持收藏 `collection`、`book` 或单个 `lesson` |
| `notebook_items`（平滑加列） | 新增可选列 `course_media_id TEXT`, `course_lesson_id TEXT` | 兼容原有 `book_id`/`page_no`，让课程内添加的生词点击可跳回原课时 |

### 3.4 ETL 导入脚本（`scripts/import-courses.ts`）
- 命令行：`npm run import:courses -- --dataset preschool`（未来升级只需 `--dataset all` 即可全量纳入 330 本，无需改表和改前端代码）。
- **关键处理步骤**：
  1. 读取 `F:\袋鼠培优\data-export\index\catalog_preschool.json` 与仓库内固化的 `section → collection → mediaId` 映射清单（保证 129 本 100% 校验通过，漏一本即报错退出）；
  2. 清洗 `en`/`cn` 中的 `\r` 脏换行、解析 `subtitles.srt` 为结构化数组、去重合并 `words.json` 入 `course_words_dict`；
  3. 自动匹配 `The Big Green Forest` 24 课（按归一化标题 / 序号）填充 `linked_book_id`；
  4. 写入原子事务，末尾执行 `VACUUM` + `PRAGMA integrity_check` + `course_search_fts` 重建，输出导入校验报告。

---

## 4. 媒体源解析与容灾切换（CDN 默认 + 本地备份一键热切换）

### 4.1 配置与 3 种运行模式
在 [server/src/config.ts](../server/src/config.ts) 增加环境变量：
- `COURSES_DB_PATH`：默认 `./data/courses.db`（不存在时课程模块优雅降级为未初始化提示，不影响精讲绘本馆正常启动）；
- `COURSE_MEDIA_DIR`：可选，本机或家庭 NAS 挂载 `F:\袋鼠培优\data-export`（Docker 只读挂载 `/app/course-media:ro`）；
- `COURSE_MEDIA_MODE`：启动默认值 `cdn`（优先级：`system_settings` 后台热切换值 > 环境变量 > `'cdn'`）。

| 模式 | 接口下发 URL 规则 | 典型部署场景 |
|---|---|---|
| **`cdn`（默认）** | 优先返回原始 CDN URL（无 CDN 时降级本地） | `yt` 生产 VPS（零 454 GB 磁盘占用、零视频出站带宽） |
| **`local`** | 统一返回 `/course-media/<encoded_rel_path>`（强制需 `COURSE_MEDIA_DIR` 就绪） | 家庭 Windows / NAS 局域网 100% 离线环境，彻底脱离外网 |
| **`hybrid`** | 返回主地址 `url`（CDN）+ 兜底 `fallbackUrl`（`/course-media/...`） | 同时有外网与本地备份的环境；前端 `onError` 自动无感回退本地 |

### 4.2 `/course-media/*` 静态 Range 服务与 CDN 加载安全规范
- **静态媒体路由**：复用 [server/src/routes/media.ts](../server/src/routes/media.ts) 的路径穿越拦截、Range `206` 与 `immutable` 缓存机制，在白名单中扩展 `.mp4`（`video/mp4`）和 `.gif`（`image/gif`），专门挂载 `COURSE_MEDIA_DIR`。
- **实测 CDN 加载红线**（6 大主域名 `cospc.51tyty.com` / `res.iiiview.net` / `cdnwstxvo.lingshi.com` / `cdnwstx.lingshi.com` / `cdnws.51tyty.com` / `cdnws.qipeiai.com` 均已实测 HTTP `200` + `Accept-Ranges: bytes`）：
  1. `res.iiiview.net` 与 `cdnws.qipeiai.com` 无 `Access-Control-Allow-Origin` 头，**前端 `<img>`/`<audio>`/`<video>` 禁止设置 `crossOrigin="anonymous"`，禁止 `fetch()` 跨域拉取媒体**；
  2. 所有外链 CDN 媒体元素统一设置 `referrerPolicy="no-referrer"`，降低上游未来增加 Referer 校验的风险；
  3. 移动端 `<video>` 必须带 `playsInline`，并在切换模式（动画 ↔ 绘本 ↔ 配音）时显式 `pause()` 旧播放器防双声道叠加；
  4. **测验题 HTML 安全净化**：`exam.json` 含富文本 `<p><img src="shared/exam_media/..."></p>`，服务端返回前先依据 `media_map` 按当前 `course_media_mode` 动态改写资源地址，前端再通过严格白名单净化（仅允许 `p/br/span/b/i/strong/u/sub/sup/img/audio` 及安全属性，剥离脚本与事件属性）彻底杜绝 XSS。

---

## 5. REST API 契约总览

沿用 [API_CONTRACT.md](./API_CONTRACT.md) 统一规范（`requireAuth` + 统一错误结构 `{ error: { code, message } }`），新增 `/api/courses/*` 路由族：

| 端点 | 方法 | 权限 | 说明与响应要点 |
|---|---|---|---|
| `/api/courses/overview` | `GET` | 登录 | 返回 6 大板块统计、用户「继续学习」前 3 条（严格 `<= 3`）及当日四闭环学习时长汇总 |
| `/api/courses/collections` | `GET` | 登录 | 按 `section` / `age` / `role` / `q` 筛选 28 个系列合集卡（带已学课时进度与收藏状态） |
| `/api/courses/collections/:slug` | `GET` | 登录 | 返回某合集详情及其下属教材分册列表（含每册 `promo_highlight`、`daily_usage`、进度） |
| `/api/courses/books/:mediaId` | `GET` | 登录 | 返回教材元信息、章节列表 `chapters[]` 及当前选中章节的分页课时列表（支持按状态/形态/关键词筛选） |
| `/api/courses/lessons/:lessonId` | `GET` | 登录 | 按需返回单课完整载荷（媒体解析后 URL、点读页图与热区、双语字幕、配音轴、本课词表、`linkedBookId`、上下课指针） |
| `/api/courses/lessons/:lessonId/exam` | `GET` | 登录 | 按需返回已重写媒体地址的规范化测验题库（主卷 + 附加卷） |
| `/api/courses/search` | `GET` | 登录 | 基于 `course_search_fts` 的课程/课时/台词全文检索（分页返回命中片段） |
| `/api/user/course-progress/:lessonId` | `PUT` | 登录 | 防抖上报课时学习进度（模式、页码/秒数、完成态、增量时长、测验得分） |
| `/api/user/course-favorites` | `GET/POST/DELETE` | 登录 | 查询与切换合集/教材/课时收藏 |
| `/api/dict/:word`（增强） | `GET` | 登录 | 查词优先级扩展：`语境补丁 > 原离线词典 > course_words_dict`（返回词图、例句、拼读音素与解析后发音 URL） |
| `/api/admin/course-settings` | `GET/PUT` | `admin` | 查看/热切换 `course_media_mode`，展示 `courses.db` 与 `COURSE_MEDIA_DIR` 就绪状态 |
| `/api/admin/course-cdn-probe` | `POST` | `admin` | 服务端抽样 `HEAD` 探测 6 大 CDN 域名连通性与延迟，供管理员决定是否切本地备份 |

---

## 6. 前端页面架构、多端导航与多模态学习器

### 6.1 多端导航对齐（严守 `AGENTS.md` 红线）
- **PC / 平板侧栏**（折叠按钮保持在顶部品牌区右侧）：
  - `启蒙课程` (`/courses`) · `精讲绘本` (`/`) · `收藏` (`/favorites`) · `生词本` (`/notebooks`) · `复习` (`/review`) · `统计` (`/stats`) · `设置` (`/settings`) · `管理后台` (`/admin`)
- **手机端底部严格 4 Tab**：
  - **`课程`** (`/courses`) · **`精讲`** (`/`) · **`词汇`** (`/notebooks`，顶部轻圆角分段切 `生词本 | 间隔复习`) · **`我`** (`/me`，收口收藏/统计/设置/管理后台)
  - 手机端进入二级子页（`/courses/collection/:slug`、`/courses/:mediaId` 及原有 `/favorites` 等）时，顶栏统一切换为 **`< 返回` + 居中标题**，并在 [AppShell.jsx](../web/src/layouts/AppShell.jsx) 的 `PHONE_SUBPAGE_TITLES` 完整注册动态标题规则。
- **视觉规范红线**：所有板块切换、年龄筛选、形态筛选、章节按钮统一使用 `--radius-sm`（`8–10px` 轻圆角矩形），`999px` 胶囊仅用于非交互状态徽章（如 `核心`、`已学完`、`含精讲版`）；所有跨页复用样式放入 `web/src/styles/pages.css`（禁止留在懒加载私有 CSS）。

### 6.2 四级渐进页面骨架（全部 `React.lazy` 懒加载）
| 路由 | 页面名称 | 布局与核心交互 |
|---|---|---|
| `/courses` | **启蒙课程大厅** | ① 紧凑页头 + 可折叠「每日 30 min 四闭环」打卡引导条；<br>② **继续学习**（严格 `<= 3` 张定宽网格，无桌面横向滚动条）；<br>③ **6 大板块切换栏**（儿歌磨耳朵 / 启蒙动画 / 分级绘本 / 自然拼读 / 趣味配音 / 原版主课）+ 年龄/角色/全文搜索工具栏；<br>④ **系列合集卡网格**（PC 4 列 / 平板 3 列 / 手机 2 列，每板块仅 2–8 张合集卡，附进度条与能力微图标；「自然拼读」合集卡展示 `Step 1~4` 闯关顺序标签）。 |
| `/courses/collection/:slug` | **系列分册页** | 展示该 IP 系列简介、适用年龄、总进度与下属分册卡片网格（如海尼曼 GK/G1、RAZ aa–E、牛津树 1–3、Vooks 1–10）；单书大 IP（SSS / 小鼠波波 / 小考拉 / Child's Play / Little Fox 1）点击合集卡自动直跳 `/courses/:mediaId`。 |
| `/courses/:mediaId` | **课程章节与课时页** | ① 头部导读卡：封面 + `promo_highlight` 亮点 + `daily_usage` 每日用法建议 + 总进度 + 收藏 + 「继续第 N 课」主按钮；<br>② 章节切换条（如 `Little Fox 1` 的 12 套故事章、`Show and Tell` 的 Unit 1–9）+ 课时状态筛选（全部/未学/已完成/含测验）+ 课内搜索；<br>③ 课时列表（序号、缩略图、时长、能力角标、测验最高分、`含精讲版` 快捷入口）；**儿歌板块额外提供「顺序连播电台」一键入口**。 |
| `/courses/:mediaId/lessons/:lessonId` | **统一多模态学习页** | 沉浸全屏（手机端隐藏底栏），顶部按本课实际能力动态渲染模式切换：`[ 📖 绘本点读 | 🎬 看动画 | 🎙 趣味配音 | 🔤 词卡(N) | 📝 测验(N) ]` + 上/下一课切换 + `linkedBookId` 时显示「精讲精读」直达按钮。 |

### 6.3 5 种核心学习形态设计要点
1. **🎵 儿歌磨耳朵电台模式（`songs` 板块专属增强）**：
   - 支持**播放列表自动连播**（顺序 / 单曲循环 / 列表循环）、**定时关闭**（10 / 20 / 30 分钟）、**音频/视频一键切换**（如 SSS 247 首可切纯音频省电熏听，Pinkfong 默认视频连播），底部常驻紧凑播放条方便切歌。
2. **📖 绘本点读模式（复用并增强现有 `BookStage` + `useBookAudioPlayer`）**：
   - 保留三端单页/双页对开、倍速、自动翻页与点词查词；
   - 新增 **点读热区叠加层**：依据 `point_reads[].rect`（归一化 `x/y/width/height`）渲染透明可点热区，点击任意热区立即 `seek(start, end)` 朗读对应句子并高亮字幕，工具栏可开关「显示点读框」；
   - 兼容 207 课教材静图练习页（无音视频时平滑隐藏音频控制条，保留翻页与缩放）。
3. **🎬 动画视频模式**：
   - 原生 `<video playsInline>` + 下方同步滚动双语字幕区（`srt_json`，支持双语/仅英文/关闭、点句跳转、单句循环、点词查词入生词本、自动连播下一集）。
4. **🎙 趣味配音模式（210 课配音专区）**：
   - 顶部视频 + 下方 `dubbing_timeline[]` 分句卡片；支持「原声示范」与「伴奏配音（视频静音 + 同步驱动 `bg_audio`）」切换；使用浏览器原生 `MediaRecorder` 实现本地逐句录音与回放对比（录音仅存当前会话内存，不上传大音频）。
5. **📝 离线测验模式（2,179 课实测题型全覆盖）**：
   - 按实测题型覆盖全部 10 类题：
     - **核心高频（占 99.4%）**：`type=1` 单选（7,957 题）、`type=3` 判断（2,001 题）、`type=5` 拼读填空（`#[:h:]#` 挖空，565 题）、`type=2` 多选（139 题）、`type=6` 排序（123 题）、`type=4` 连词成句（106 题）；
     - **低频与兜底（占 0.6%）**：`type=11` 看图匹配（48 题）、`type=10` 选词填空（11 题）、`type=801` 阅读理解单选（6 题）、`type=13/18`（共 4 题，降级为题干浏览+显示参考答案）。
   - 支持即时判分、错题解析、错题重做，并把最高分写入 `course_progress.best_exam_score`。

---

## 7. 分阶段开发路线、验收门禁与生产升级 SOP

> 遵循 [AGENTS.md](../AGENTS.md) 纪律：每阶段结束后均须通过 `npm run verify:all`（含新增课程 API 与安全回归测试）及 Magpie Browser **桌面（1440×900）/ 平板 / 手机（390×844）** 三端实机视觉与网络流验收（控制台 0 报错）。

### Phase C1：数据底座、6 板块大厅与核心视听/点读闭环（最高价值 MVP）
- **后端**：
  1. 固化 `preschool` 6 大板块 × 28 合集映射表，编写 `scripts/import-courses.ts` 生成 `data/courses.db`（含 FTS5 与 `The Big Green Forest` 24 课 `linked_book_id` 关联）；
  2. 扩展 `englishbooks.db` 增量表（`system_settings`、`course_progress`、`course_favorites`、`notebook_items` 课程来源列）；
  3. 实现 `CourseMediaResolver`（`cdn` / `local` / `hybrid`）、`/course-media/*` 静态 Range 服务与 `/api/courses/*` 核心接口；
  4. 补充隔离临时库集成测试（权限、FTS5 搜索、路径穿越、媒体模式切换、进度落盘）。
- **前端**：
  1. 升级 [AppShell.jsx](../web/src/layouts/AppShell.jsx) 双端导航（PC 新增「启蒙课程」；手机 4 Tab 为 `课程 / 精讲 / 词汇[生词|复习] / 我`）；
  2. 完成 `/courses`（6 板块 + 28 合集卡 + 继续学习 `<= 3` 卡 + 年龄/核心筛选 + 搜索）、`/courses/collection/:slug`、`/courses/:mediaId`（章节分页与导读卡）；
  3. 完成 `/courses/:mediaId/lessons/:lessonId` 首期 3 大主力形态：**绘本点读（含热区叠加层）**、**动画视频（外挂双语点词字幕）**、**儿歌磨耳朵连播电台（顺序/循环/定时关闭/音视频切换）**。
- **阶段验收**：导入报告校验 `129 本 / 5,297 课 / 0 漏书`；抽测 6 大板块典型样本（SSS、佩奇、海尼曼 GK、牛津自然拼读、Super Safari 静图页、Little Fox 1 联动跳转）三端播放与进度同步全通。

### Phase C2：词卡打通、离线测验与趣味配音闭环
- **词卡与查词打通**：
  - 实现学习页 `🔤 本课词卡`（词图、音标、英美发音、拼读音素拆解、双语例句发音、一键批量/单个入生词本）；
  - 增强 `/api/dict/:word` 接入 `course_words_dict` 兜底；生词本支持点击直接跳回原课程课时。
- **离线测验引擎**：
  - 实现服务端 `media_map` 重写与前端白名单 HTML 净化组件，覆盖实测全部 10 类题型（单选/判断/填空/多选/排序/连词/匹配/选词/阅读/降级兜底），交卷计分写入 `course_progress`。
- **趣味配音秀**：
  - 实现 `dubbing` 板块 210 课专属配音器（原声示范 ↔ 伴奏 `bg_audio` 同步播放 + 分句时间轴 + 浏览器 `MediaRecorder` 本地录音回放）。
- **阶段验收**：实测海尼曼/RAZ/牛津树/Phonics World 各类题型交卷与错题重做（确认 0 XSS 风险、图片音频 0 404），实测 Yakka Dee / Bluey / Vooks 配音伴奏同步与录音回放。

### Phase C3：四闭环看板、管理后台容灾面板与生产无损发布
- **体验与统计融合**：
  - `/courses` 顶部上线「今日 30 min 四闭环」打卡进度条；`/stats` 合并展示「精讲绘本 + 启蒙课程」双馆阅读/听看/测验成长统计；
  - 在原有精讲阅读器（[Reader.jsx](../web/src/pages/Reader.jsx)）为重合集增加「🎬 原版动画 / 📝 课后测验」快捷回跳入口。
- **管理员容灾面板（`/admin`）**：
  - 新增「课程数据源」设置卡片：一键热切换 `CDN 直连 / 本地离线 / 混合兜底`，显示 `courses.db` 状态、`COURSE_MEDIA_DIR` 挂载状态，提供「探测 6 大 CDN 连通性」一键按钮。
- **三端终验与生产发布（`yt` · `huiben.1616516.xyz`）**：
  1. 执行 `npm run verify:all` 全绿；Magpie Browser 完成 1440×900、平板横竖屏、390×844 四视口全链路验收（深浅色主题、直达子页、0 控制台错误）；
  2. 将构建好的 `data/courses.db`（~60–90 MB）同步至 `yt` 宿主机挂载目录（无需上传 454 GB 媒体，生产默认 `COURSE_MEDIA_MODE=cdn`）；
  3. 严格按 [AGENTS.md](../AGENTS.md) SOP 热备 `englishbooks.db` 与 `docker-compose.yml` → 打 Git Tag 触发 GHCR 构建 → `docker pull` 无损滚动更新 → 核验 `healthy`、`PRAGMA integrity_check = ok`、核心表行数一致及公网 `/api/health` 返回 200。
