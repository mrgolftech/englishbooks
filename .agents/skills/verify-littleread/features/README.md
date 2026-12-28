# EnglishBooks Feature Map（用户视角功能地图）

> 参考 `pstack` Feature Map 规范：**工具给 Agent 控制权，Feature Map 给 Agent 上下文**。本文档只描述用户可见入口、可观测验收标准、对应参考图与 Gotchas，不堆砌源码实现细节。

## Baseline Preconditions（基线前置条件）
1. 本地生产服务运行于 `http://127.0.0.1:4199`（或指定端口），`/api/health` 返回 `200 OK`。
2. 种子账号：`admin` / `ChangeMe123!`（具有管理员权限，可同时覆盖普通学习端与 `/admin`）。
3. 数据已就绪：129 册学龄前课程（`data/courses.db`）+ 438 册动画精讲绘本（`data/englishbooks.db` + `media/`）。

## Driving Conventions（驱动与取证规范）
1. **操作工具**：统一使用 `magpie-browser` MCP（独立后台 tab，不打扰用户当前浏览）。
2. **定位优先级**：优先用 `browser.find("中文文本/ARIA名称")` 获取 `ref` 执行点击/输入；避免脆弱深层 CSS 路径。
3. **双证据要求**：
   - 每个目标页必须注入 `scripts/ui-audit-probe.js` 采集确定性几何/健康 JSON；
   - 必须通过 `screenshot`（带 `width/height/scale/mobile`）截取指定视口图片，并核对 `console(level="errors")` 为 0。
4. **诚实汇报**：若某路径因网络、媒体加载或前置条件不可达，必须明确记录 `BLOCKED + 原因`，禁止跳过冒充通过。

## Features 索引表（11 个核心视觉与交互验收面）

| ID | 功能域 | 路由 / 样例入口 | 对应参考图 | 核心验收视口 |
|---|---|---|---|---|
| F01 | 横版童趣首页（首屏 + 板块画廊） | `/courses` | `01`, `02`, `03` | `phone-land`, `pad-land`, `pc-wide`, `phone-port` |
| F02 | 分类书架（分级绘本 / 动画精讲） | `/courses?section=readers` & `?section=intensive-books` | `04`, `12` | `phone-land`, `pad-land`, `pc-wide` |
| F03 | 全屏搜索 | 首页右上点击「搜索」 | `13`（升级全屏） | `phone-land`, `pad-land` |
| F04 | 绘本课时大卡 & 多单元教材页 | `/courses/54684325`（海尼曼GK）& `/courses/54683316`（牛津自拼1） | `05`, `11` | `phone-land`, `pad-land` |
| F05 | 全屏沉浸点读器（含热区/提示/设置） | `/courses/54684325/lessons/22347024?mode=read` | `06`, `09`, `10` | `phone-land`, `pad-land` |
| F06 | 动画精讲阅读器（双音轨+查词） | `/read/big-green-forest-001` | `06`, `10` | `phone-land`, `pad-land` |
| F07 | 快乐听（暖纸白黑胶熏听） | `/courses/54684325/lessons/22347024?radio=1` | 自研暖纸白标杆 | `phone-land`, `pad-land` |
| F08 | 趣味配音 & 同步测验 | `/courses/63317733/lessons/28931378` & `/courses/54684325/lessons/22347024?mode=exam` | 单屏学习舞台 | `phone-land`, `pad-land` |
| F09 | 全书背单词（选词 + 四选一图文练词） | `/courses/54684325/words` | `07`, `08` | `phone-land`, `pad-land` |
| F10 | 个人中心子页（统计/生词本/收藏/设置） | `/stats`, `/notebooks`, `/favorites`, `/settings` | 单屏双栏子页 | `phone-land`, `pad-land` |
| F11 | 独立运营管理后台 | `/admin` | 独立工具后台 | `phone-land`, `pc-wide` |

详细操作配方与 Gotchas 见 [core-pages.md](core-pages.md)。
