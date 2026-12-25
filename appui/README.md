# EnglishBooks（趣听绘本）手机端 & Pad 端横版 App UI 规划包

本目录沉淀 **趣听绘本（LittleRead / EnglishBooks）** 手机端与 Pad 端横版儿童 App 的参考视觉、套壳技术选型、原生防露馅架构与 UI 设计约束，作为后续 Phase L1–L4 开发的唯一设计真源。

---

## 1. 目录索引

| 文件 / 目录 | 内容说明 |
|---|---|
| [APP_ARCHITECTURE_AND_SHELL_SPEC.md](APP_ARCHITECTURE_AND_SHELL_SPEC.md) | **套壳技术选型与原生防露馅规范**：基于同工作区 `english`（EchoClip）真机打磨的极简 Kotlin WebView 壳方案（~0.7–0.9 MB、`sensorLandscape` 原生锁横屏、Android 15 挖孔适配、四层零闪烁启动屏、弹窗零域名暴露、本地 `127.0.0.1` 回环 206 离线媒体、`WebAssetCache`、VPN 断网判定与 GitHub Actions 零 SDK 云端构建）。 |
| [DESIGN_GUIDELINES_AND_CONSTRAINTS.md](DESIGN_GUIDELINES_AND_CONSTRAINTS.md) | **横版 App UI 设计准则与约束**：独立品牌与暖黄/浅蓝白双场景色板、儿童触控人机规范、手机横屏（`844×390`）与 Pad 横屏（`1024×768+`）自适应梯度、5 大核心页面布局规范、数据边界与验收红线。 |
| `references/` | **13 张横版参考交互截图**（按业务流程编号归档，仅作交互布局与视觉节奏参考，严禁直接复用第三方品牌、商标与版权 IP 图）。 |

---

## 2. 参考图清单（`references/`）

| 编号 | 文件名 | 对应视图 | 核心借鉴要点 |
|---|---|---|---|
| 01 | [01-home-dashboard.jpg](references/01-home-dashboard.jpg) | 横版童趣首页（首屏） | 暖黄底色、左上胶囊品牌徽标、右上图文快捷入口、左侧个人激励卡 + 2×2 宫格 |
| 02 | [02-home-sections-gallery.jpg](references/02-home-sections-gallery.jpg) | 横版首页（板块画廊） | 蓝色竖书签 + 回形针装饰大圆角分区容器、横向滑动、1+2 卡片节奏 |
| 03 | [03-home-reading-zone.jpg](references/03-home-reading-zone.jpg) | 横版首页（阅读区） | 2×4 卡片分组 + 右侧竖排「查看全部 >」 |
| 04 | [04-category-shelf-reading-ready.jpg](references/04-category-shelf-reading-ready.jpg) | 分类书架（分级阅读） | 左侧白底圆角系列栏 + 右侧 4 列大封面 + `可测评` 角标 + 右上搜索/收藏 |
| 05 | [05-book-lessons-cards.jpg](references/05-book-lessons-cards.jpg) | 绘本课时横滑卡片 | 顶栏 `快乐听 / 背单词 / 搜索`、卡顶 `1/16` 序号、底栏 `阅读 / 录音 / 单词` 一键直达 |
| 06 | [06-reader-point-read-fullscreen.jpg](references/06-reader-point-read-fullscreen.jpg) | 全屏沉浸式点读器 | 满高无遮挡插画、四角悬浮控制（模式组 / 听·点读·设置 / 目录·本页 / 提示▲） |
| 07 | [07-vocab-word-picker.jpg](references/07-vocab-word-picker.jpg) | 全书背单词选词页 | 左选 Level/Unit、右按课分组勾选单词气泡、`全选` + `开始练习` |
| 08 | [08-vocab-4choice-quiz.jpg](references/08-vocab-4choice-quiz.jpg) | 2×2 四选一图文练词 | 左上剩余词数、右上收藏星标、大图+单词/例句朗读 + 2×2 大圆角释义按钮 |
| 09 | [09-reader-settings-modal.jpg](references/09-reader-settings-modal.jpg) | 点读器设置弹窗 | 3 种点读模式预览卡 + `0.5x–2.0x` 倍速滑杆 + `小/中/大` 字号 + 中文翻译 Toggle |
| 10 | [10-reader-hint-drawer.jpg](references/10-reader-hint-drawer.jpg) | 点读器底部提示抽屉 | 右下 `提示 ▼` 展开字幕浮窗 + `A/中` 翻译切换 |
| 11 | [11-textbook-unit-tabs-cards.jpg](references/11-textbook-unit-tabs-cards.jpg) | 分单元教材课时页 | 顶栏 `快乐听 / 同步练 / 背单词`、横向 Unit 胶囊切换、已完成按钮蓝勾 `✓` |
| 12 | [12-category-shelf-textbooks.jpg](references/12-category-shelf-textbooks.jpg) | 分类书架（原版主课） | 左栏长列表滚动 + 右侧多册教材封面卡片网格 |
| 13 | [13-category-search-modal.jpg](references/13-category-search-modal.jpg) | 居中搜索弹窗 | 范围下拉（课本/课时/绘本）+ 搜索框 + 取消/蓝色确定，保持顶栏清爽 |

---

## 3. 分阶段实施路线（Phase L1–L4）

| 阶段 | 交付目标 | 验收重点 |
|---|---|---|
| **Phase L1** | 横版布局壳（`KidsLandscapeShell`）+ 童趣首页 + 分类书架（含搜索弹窗）+ Unit 切换与横向课时大卡 | 手机横屏 `844×390`、Pad `1024×768`、PC `1440×900` 零退化，明暗双主题 |
| **Phase L2** | 全屏沉浸式横屏绘本点读器（四角悬浮栏 + 设置弹窗 + 底部可折叠 `提示 ▲` 字幕抽屉） | 覆盖 129 册启蒙点读热区与 438 册精讲双音轨，翻页/倍速/中译持久化正常 |
| **Phase L3** | 全书选词页 + 2×2 四选一图文练词（联动生词本与 SM-2）+ `MediaRecorder` 逐句录音对比回放 | 4,911 词典干扰项无重复，错词重练与生词收藏闭环，录音回放流畅 |
| **Phase L4** | `android/` 极简 Kotlin 横屏 WebView 壳 + `LittleReadNative` Bridge + `WebAssetCache` + `LocalMediaServer` + GitHub Actions 云端 APK 构建 | 真机验证全部防露馅与离线铁律（锁横屏、挖孔、启动屏、弹窗零域名、VPN 断网零白屏） |
