---
name: verify-littleread
description: Automated UI verification, DOM geometry probing, and multi-agent visual/UX critique for EnglishBooks (LittleRead) using Magpie Browser. Use before/after any UI refactor or aesthetic optimization.
---

# verify-littleread（趣听绘本 UI 自动化验收与多 Agent 协同优化技能）

本技能基于 `pstack`「Verification + Feature Map + 独立盲审 Judge」理念，专为 `englishbooks`（暖纸白单轨横屏儿童产品）设计，**全程使用 `magpie-browser` 插件驱动真实浏览器，不使用 Playwright 或独立 CDP 进程**。

## 1. 铁律（Hard Invariants）
1. **先跑静态硬门禁**：每次修改后必须先通过 `npm run lint:ui` 与 `npm run verify:all`，未过不进浏览器验收。
2. **双证据闭环**：每个验收页面必须同时产出 ① `scripts/ui-audit-probe.js` 的**确定性几何/健康 JSON** + ② `magpie-browser` 的**真实视口截图**；缺一不可。
3. **禁止盲信通过**：任何页面如无法到达或数据缺失，必须如实标为 `BLOCKED`，严禁绕路伪装通过。
4. **独立盲审防偏见**：UI 审美与交互评价必须委派**全新独立上下文的 Visual Taste Judge Subagent**，只喂入 `appui/references/XX.jpg`（标杆图）+ 当前截图 + `VISUAL_RUBRIC.md`，不喂改动自述，杜绝“自己夸自己好看”。

## 2. 标准视口矩阵（通过 `magpie-browser` `screenshot` 参数切换）
| 视口代号 | 参数 | 对应目标设备 |
|---|---|---|
| `phone-land` | `width: 844, height: 390, scale: 2, mobile: true` | 主流手机横屏（核心主战场） |
| `pad-land` | `width: 1024, height: 768, scale: 2, mobile: false` | iPad 4:3 横屏（核心主战场） |
| `pc-wide` | `width: 1440, height: 900, scale: 1, mobile: false` | PC 宽屏复用验证 & `/admin` 表格 |
| `phone-port` | `width: 390, height: 844, scale: 2, mobile: true` | 竖屏兜底引导条抽检 |

## 3. 执行 SOP（5 步闭环）
1. **Launch**：在工作区启动本地生产服务（`PORT=4199 NODE_ENV=production node server/dist/index.js`），确认 `/api/health` 返回 200。
2. **Auth**：使用 `magpie-browser` 打开独立后台 tab 访问 `http://127.0.0.1:4199/login`，用测试账号（`admin` / `ChangeMe123!`）登录；确认跳转 `/courses`。
3. **Probe & Capture**：对照 `features/README.md` 与 `features/core-pages.md`，用 `browser(action="run")` 依次导航各目标页、执行交互动作、注入 `scripts/ui-audit-probe.js` 采集硬指标 JSON、检查 `console(level="errors")` 为 0，并分别截取目标视口 PNG/JPG。
4. **Judge & Hill-Climb**：
   - 将截图矩阵 + 对应 `appui/references/XX.jpg` + `VISUAL_RUBRIC.md` 交给 Visual Taste Judge Subagent 打分（满分 10 分，列出 P0/P1/P2 像素级缺陷）；
   - 由 UI Builder Subagent 仅针对评分最低的 1–2 个页面域做原子重构；
   - 重跑 `verify:all` → 重新抓图 → Judge 做 Before/After 双图盲评，直至目标页硬指标 0 违规且审美分 `>= 8.5/10`。
5. **Cleanup**：关闭本次创建的 `magpie-browser` 测试 tab，终止临时本地服务进程，输出结构化验收对比报告给用户终审。
