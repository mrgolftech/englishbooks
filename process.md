# EnglishBooks 全栈绘本有声书平台开发与测试进度记录

> 关联文档：[README.md](./README.md) ｜ [技术方案](./docs/TECHNICAL_PLAN.md) ｜ [API 契约](./docs/API_CONTRACT.md) ｜ [测试与安全指南](./docs/TESTING_AND_SECURITY.md) ｜ [安全审计日志](./test/security-audit-log.md)  
> 最后更新：2026-12-15（**全阶段开发、安全加固、并发终端管控与独立复核均已闭环完成，达到可部署上线态**）

---

## 1. 阶段总览

| 阶段 | 核心内容 | 当前状态 | 关键结果与验收结论 |
|---|---|---|---|
| **Phase 0** | 盘点 `FivePictureBooks` 与 `english` 资产，锁定架构决策并产出技术方案 | ✅ 已完成 | 锁定 `better-sqlite3`（WAL）、仅管理员建号、纯成品归档 `media/`、单端口同源托管 |
| **Phase 1** | 工程脚手架、纯成品媒体白名单归档与 ETL 事务入库 | ✅ 已完成 | 归档 **10,135 个文件（1,631.1 MB，0 缺失 0 杂文件）**；入库 6 套 438 册 / 4,345 页 / 3,307 词条 / 60 语境补丁；`verify:phase1` **14/14 PASS** |
| **Phase 2** | Express 全套 REST API（39 端点）、双层鉴权、RBAC 与 `/media/*` Range 服务 | ✅ 已完成 | 产出 `API_CONTRACT.md` 与隔离库集成测试 `api.test.ts`（**6/6 PASS**），零公开注册、路径穿越 403、Range 206 验证通过 |
| **Phase 3** | 前端三端响应式壳子（手机/平板/电脑）、登录链路与书架系统 | ✅ 已完成 | Magpie Browser 交互与四视口审图通过（2/3/4/5–6 列无溢出，24/24 封面 0 裂图，去重重复 `mission` 展示，补 `favicon.svg`） |
| **Phase 4** | 核心绘本阅读器 React 化（双音轨、对开、点词查词/补丁/入生词本、精讲、进度同步） | ✅ 已完成 | 4 类代表样本书（标准 / 语境补丁 / 无声页 / Space Patrol 055 印刷封面与无精讲降级）+ 四视口审图通过；修复空句型小标题 |
| **Phase 5** | 学习闭环 5 页（收藏/生词本/SM-2 复习/统计/个人设置与设备）+ `/admin` 管理后台 | ✅ 已完成 | 多账号 RBAC E2E（建号→拦 `/admin`→加生词→SM-2 复习→管理员停用旧 JWT 立即 401）与四视口审图通过 |
| **Phase 6** | 生产单端口缓存分层加固、跨平台启动脚本、部署手册与五视口全链路终验 | ✅ 已完成 | `index.html no-cache`、`/assets` 与 `/media` `immutable`、新增 `start-prod.mjs` / `verify:all` / `README.md` 与测试安全文档 |
| **体验打磨** | 真机反馈优化：台词排版、中英左对齐、手机横屏字幕与双层全屏模式 | ✅ 已完成 | 合并 `\n\n` 与去 `\u00ad`、新增 `--font-en` 与 `-0.45em` 光学悬挂、短边 `<540px` 精准识别手机横屏（52%/48% 并排）、双层全屏兼容 iOS/Android |
| **安全加固** | 响应第三方安全审计（3 高危 + 5 中危 + 2 低危共 10 项）全量修复与回归 | ✅ 已完成 | 修复 H-1~H-3 / M-1~M-5 / L-1~L-2；新增 `security.test.ts`；`.env` 换 48B 强密钥；严格 CSP 实机 0 违规 |
| **并发管控** | 同时在线设备数限制（默认 3 台，LRU 自动淘汰 + 账号级上限覆盖）与独立复核 | ✅ 已完成 | 毫秒级 `last_seen_at` LRU 淘汰、单账号 `max_devices` 覆盖与前端轻提示；修复第三方复核指出的 `AdminModals.jsx` 弹窗状态缺陷并获二次独立实机复核通过 |

---

## 2. 关键能力与代码落地明细

### 2.1 数据与媒体资产（完全自包含）
- **媒体库**（`media/`）：10,135 个真实引用成品文件（`1,631.1 MB`），彻底剥离制作期 `.py/.log/.err/.json/.js/_qa` 等约 1,575 个杂文件；支持幂等增量校验。
- **数据库**（`data/englishbooks.db`，约 `6.2 MB`，`better-sqlite3` WAL + 外键约束）：17 张规范表，含平滑无损迁移（已自动兼容旧库新增 `devices.session_nonce` 与 `users.max_devices`）。

### 2.2 安全基线与并发设备管控（全部经审计与复核确认）
- **密钥与算法（H-1 / L-1）**：生产模式对默认占位或 `<32` 字节 `JWT_SECRET` 硬拒绝启动（`process.exit(1)`）；签验显式锁定 `HS256`；本地 `.env` 已生成 48 字节强随机密钥。
- **会话与强制改密（H-2 / H-3 / L-2）**：`devices.session_nonce` 绑定 JWT `jti`，根治同 `device_id` 重登复活旧 Token；`must_change_password = 1` 后端强拦业务 API 返回 `403 PASSWORD_CHANGE_REQUIRED` 且前端锁定 `/settings`；登录缺失用户执行虚拟 bcrypt 消除耗时差。
- **并发终端限制（默认 3 台，LRU）**：`MAX_ACTIVE_DEVICES=3`（`0` 不限）+ `users.max_devices` 单账号独立覆盖；超限时在登录事务内按 `last_seen_at DESC` 保留最近 3 台并清空被踢设备 `session_nonce`（下次请求立即 `401`）；管理员调低上限时即时裁剪；前端提供设备上限展示与淘汰轻提示。
- **接口与媒体加固（M-1 ~ M-5）**：`TRUST_PROXY` 默认 `0`、登录（IP + 账号双维度）与改密限流、关闭 `X-Powered-By`、下发严格 `Content-Security-Policy`、`GET /api/dict/%25` 返回 `400`、RFC 7233 `Range`（`bytes=-` `416`、后缀范围 `206`）与流 `error`/`close` 销毁、`bookId` 预检、管理端正整数 ID/存在性校验、`LIKE ESCAPE '\'` 转义。

---

## 3. 全量验证与第三方独立复核记录

### 3.1 自动化回归套件（`npm run verify:all`）
- **资产与数据库一致性**（`scripts/verify-phase1.ts`）：**14/14 PASS**（10,135 文件 0 缺失、9,303 条 DB 媒体路径 100% 物理存在、`foreign_key_check` 0 违规、0 条 `\r` 脏词条）。
- **后端静态检查与编译**：`server:typecheck` 0 错误、`server:build` 0 错误。
- **后端集成与安全测试**（`server/tests/api.test.ts` + `server/tests/security.test.ts`）：**12/12 PASS（0 fail）**，覆盖：
  - 健康检查、无公开注册（404）、RBAC（403）、最后管理员防自锁（400）、载荷体积预算、语境补丁与词形回退、学习/SM-2 闭环、踢设备/重置密码/停用即时 401、路径穿越拦截；
  - H-1 生产弱密钥启动拒绝、H-2 同设备重登不复活旧 JWT、H-3 强制改密拦截与解锁、M-2 `%25` 返回 400、M-3 RFC 7233 `bytes=-`/`bytes=-100`、M-4 无 `X-Powered-By` + 严格 CSP、M-5 无效 `bookId`/ID/空设备踢出/改密 429/`LIKE` 转义、L-1 `alg:none` 拒绝；
  - 默认 3 台 LRU 淘汰（刷新 `dev_1` 后第 4 台淘汰最久未活跃的 `dev_2`）与管理员调低单用户上限即时裁剪。
- **前端检查与打包**：`web:lint`（`oxlint src`，0 warnings, 0 errors），`web:build`（1.32–1.43s 通过，产出 `assets/index-R3P7DvJM.js` gzip 105.88 KB + `index-CXDhfbqP.css` gzip 5.69 KB）。
- **依赖漏洞扫描**：`server/` 与 `web/` 的 `npm audit` 均为 **0 漏洞**。

### 3.2 实机浏览器与第三方独立复核结论
- **五视口渲染与布局**：电脑 `1440×900`、平板横 `1024×768`、平板竖 `768×1024`、手机竖 `390×844`、手机横 `844×390` 全流程 **0 水平溢出、0 裂图、0 JS 报错、0 CSP 违规（`securitypolicyviolation` = 0）**。
- **独立安全与并发复核（第三方测试 Agent）**：
  - 全量验证 H-1 ~ H-3、M-1 ~ M-5、L-1 ~ L-2 修复及线上 `http://127.0.0.1:4100` 3 台 LRU 淘汰 + 管理员单账号覆盖（`51` 拒 `400`、`2` 裁剪生效、`null` 恢复默认 `3`）；
  - 独立复核并确认 `AdminModals.jsx` 弹窗状态缺陷已闭环修复：经真实 Chromium CDP（`test/verify-modals-cdp.cjs`）实测，清空已设上限恢复默认 `3`、跨用户不串值（设备弹窗与重置密码弹窗）、同用户未保存重开重置均 100% 通过。

---

## 4. 当前运行状态与公网部署前待办

### 4.1 本机服务与内置测试账号
- **单端口生产服务**（`npm run start:prod`）：当前持续运行于 `http://127.0.0.1:4100`（局域网 `http://192.168.3.8:4100`）。
- **测试账号**（供本地联调与复验）：
  - 管理员：`admin` / `ChangeMe123!`（active）
  - 普通成员：`demo` / `Demo123456`（active）
  - 停用样本：`member_e2e` / `TestPass123!`（disabled）
- **公网隧道**：此前临时 Cloudflare Quick Tunnel 已随重启关闭，当前无公网暴露；如需临时外网访问可执行 `cloudflared tunnel --protocol http2 --url http://127.0.0.1:4100`。

### 4.2 正式对外/VPS 上线前待办（运维清单）
- [ ] 登录 `admin` 在「个人设置」中修改默认管理员密码（替换 `ChangeMe123!`），并按需清理测试账号 `member_e2e` / `demo`；
- [ ] 若部署在 Nginx / Nginx Proxy Manager 或 Cloudflare Tunnel 之后，将 `.env` 中 `TRUST_PROXY` 设为 `1`，并按 [README.md](./README.md) 配置透传 `Range` 头、关闭 `proxy_buffering` 与启用 HTTPS HSTS；
- [ ] 为 `data/englishbooks.db` 配置定期备份（全部用户与学习数据集中于该单文件）。
