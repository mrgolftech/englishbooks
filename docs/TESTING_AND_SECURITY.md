# EnglishBooks 测试、本机服务与安全审计指南（白盒 / 黑盒 / 漏洞扫描）

> 面向后续接手进行**白盒代码审计、黑盒功能/渗透测试及自动化漏洞扫描**的 Agent 与测试人员。  
> 项目根目录：`E:\agent-space\2026-12\englishbooks`

---

## 1. 本机已启动测试服务与接入方式

### 1.1 当前本机运行中的服务（生产单端口模式）
- **本地主地址（推荐高频扫描/黑盒测试直连）**：`http://127.0.0.1:4100`
- **局域网地址（手机/平板真机测试）**：`http://192.168.3.8:4100`
- **健康探针**：`GET http://127.0.0.1:4100/api/health` → 期望 `200 { "ok": true }`（精简最小输出，不暴露书目数量、媒体状态或版本）
- **单端口架构**：同一个 `4100` 端口同时托管：
  - `/` 与所有前端 SPA 路由（来自 `web/dist`，`index.html` 为 `Cache-Control: no-cache`）
  - `/assets/*`（Vite 哈希构建静态资源，`immutable` 1 年缓存）
  - `/api/*`（全部 38 个 REST API）
  - `/media/*`（10,135 个纯成品图片与音轨，`Range 206` 流式传输）

### 1.2 公网临时隧道（Cloudflare Quick Tunnel）
- **当前临时地址**：`https://continuity-fruit-shopzilla-wma.trycloudflare.com`（指向 `http://127.0.0.1:4100`，未加 Cloudflare Access 密码层）。
- **启动命令参考**（因本机代理环境拦截 UDP QUIC 7844 端口，需强制 HTTP/2）：
  ```powershell
  & "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --protocol http2 --url http://127.0.0.1:4100
  ```
- **扫描建议**：请将高频漏洞扫描、Fuzz 与暴力爆破测试定向到 `http://127.0.0.1:4100`，避免触发 Cloudflare 边缘限流或滥用条款。

### 1.3 服务启停与隔离测试方法
```bash
# 1. 启动单端口生产服务（如 4100 未在运行）
npm run build && npm run start:prod

# 2. 开发双端口模式（后端 4100 + Vite 前端热更新 5173）
npm run server:dev
npm run web:dev

# 3. 跑完备自动化回归（不污染正式库，使用临时目录拷贝 DB）
npm run verify:all
```
> **防污染建议**：若需要做破坏性写测试或大量脏数据 Fuzz，建议先复制 `data/englishbooks.db` 到临时路径，通过环境变量 `DB_PATH=/tmp/test.db PORT=4199 node server/dist/index.js` 起独立测试实例，避免影响正式库数据。

### 1.4 内置测试账号（本地 `.env` 与 `data/englishbooks.db`）
| 用户名 | 密码 | 角色 | 状态 | 用途 |
|---|---|---|---|---|
| `admin` | `ChangeMe123!` | `admin` | `active` | 管理员权限测试、`/api/admin/*` 与后台审计 |
| `demo` | `Demo123456` | `member` | `active` | 普通用户阅读、学习与垂直/水平越权测试基线 |
| `member_e2e` | `TestPass123!` | `member` | `disabled` | 已停用账号拒绝登录（403）与旧 Token 拒绝（401）样本 |

---

## 2. 白盒代码审计地图（关键文件与攻击面索引）

| 审计维度 | 源码位置 | 核心实现与重点核查点 |
|---|---|---|
| **应用装配 / CORS / SPA 缓存** | `server/src/app.ts` | `x-powered-by` 已关闭、`TRUST_PROXY` 环境变量控制（默认 `0`）、CORS 源白名单、`express.json({ limit: '1mb' })`、`/assets` immutable 与 `index.html` no-cache |
| **安全头与限流** | `server/src/middleware/security.ts` | 严格 `Content-Security-Policy`、`X-Robots-Tag: noindex, nofollow`、`COOP: same-origin`、`CORP: same-origin`；`/api` 全局宽松限流 + 登录双维度限流（20次/IP + 15次/账号 / 15m）+ 注册/改密限流 |
| **认证、JWT 与即时失效** | `server/src/utils/jwt.ts`、`server/src/utils/devices.ts`、`server/src/middleware/auth.ts`、`server/src/routes/auth.ts` | `HS256` 算法白名单；`requireAuth` 与 `requireMediaAuth` 实时核验 `status` + `token_version` + `devices.revoked_at` + `devices.session_nonce === jti`；**`HttpOnly; SameSite=Lax; Secure` 会话 Cookie `lr_media_token` 保护 `/media` 与 `/course-media`**（`/login`、`/register`、`/password`、`GET /api/auth/me` 自动写入，`/logout` 清除）；同时在线设备默认上限 3 台，超限按 LRU 淘汰；`must_change_password = 1` 后端强拦 `403` |
| **CI 安全双门禁** | `scripts/lint-security.mjs`、`scripts/security-http-check.mjs` | 静态契约 lint（分类挂载、router 级 `requireAuth`/`requireAdmin`、限流器、`private` 缓存、`{"ok":true}`、`robots.txt`、dotfile `404`）+ 隔离临时库真实 HTTP 安全矩阵；已接入 `npm run verify:all`、`.github/workflows/ci.yml` 与 `release-docker.yml` |
| **RBAC 与水平/垂直越权** | `server/src/routes/admin.ts`、`server/src/routes/user.ts`、`server/src/routes/learning.ts` | `/api/admin/*` 全量挂 `requireAdmin`；正整数 `:id` 校验、`LAST_ADMIN_PROTECTED` 防自锁、踢设备校验目标存在与 `changes`；生词本/条目/进度/收藏/设备按 `req.authUser.id` 绑定 |
| **SQL 注入与 LIKE 转义** | `server/src/db/schema.ts`、`server/src/utils/sql.ts`、`server/src/routes/*.ts` | 全项目使用 `better-sqlite3` 参数化绑定，`LIKE` 查询统一 `escapeLike()` + `ESCAPE '\'` |
| **文件读取与路径穿越** | `server/src/routes/media.ts` | 路径前缀隔离、7 种后缀白名单、符合 RFC 7233 的 `Range` 解析（空范围 `416`、后缀范围精确切片）与流 `error`/`close` 自动销毁 |
| **前端存储与 XSS 面** | `web/src/api/client.js`、`web/src/components/reader/BookStage.jsx`、`web/src/pages/Admin.jsx` | JWT 存于 `localStorage('eb_auth_token')`；全前端零 `dangerouslySetInnerHTML` / `innerHTML`；检验后端用户输入字段（昵称、生词本名、备注、审计详情）的展示转义 |

---

## 3. 安全基线与 CI 兜底约束（v0.9.3+ 现行标准）

1. **全量默认鉴权（含媒体）**：除 `GET /api/health` 与 `POST /api/auth/{login,register}`（邀请码门禁）外，全部 `/api/*`、`/media/*` 与 `/course-media/*` 均强制鉴权；`/media` 与 `/course-media` 经 `requireMediaAuth` 校验 `Bearer` 或 `HttpOnly; SameSite=Lax; Secure` Cookie `lr_media_token`，并返回 `Cache-Control: private, max-age=86400`。`sw.js` 跳过 `/media/`、`/course-media/` 与 `/robots.txt`。
2. **最小暴露与反扫描**：`GET /api/health` 仅允许返回 `{"ok":true}`；全站返回 `X-Robots-Tag: noindex, nofollow`、`COOP: same-origin`、`CORP: same-origin` 与 `web/public/robots.txt`（`Disallow: /`）；SPA 回退拦截 dotfiles（`/.env`、`/.git/HEAD`）与缺失静态后缀并返回 `404`。
3. **生产密钥与速率限制**：`server/src/index.ts` 在生产模式对默认/弱 `JWT_SECRET` 启动硬阻断；`/api` 启用全局限流，`/login`、`/register`、`/password` 启用独立限流。
4. **自动化门禁**：提交前必跑 `npm run verify:all`（含 `lint:security` + `security:http`）；`.github/workflows/ci.yml` 与 `release-docker.yml` 强制执行静态与临时库 HTTP 安全矩阵，任意一项回退直接阻断合并与镜像发布。

---

## 4. 黑盒测试与漏洞扫描推荐用例清单

1. **认证与会话安全**
   - 邀请码注册探测：空体 `POST /api/auth/register` 必须返回 `400 INVITE_CODE_REQUIRED`，未带有效邀请码不得枚举用户名/邮箱；
   - 未鉴权媒体探测：`/media/*` 与 `/course-media/*` 未带 Cookie/Bearer 必须返回 `401`；
   - 弱/错凭据与停用账号：`member_e2e` 登录必须返回 `403 ACCOUNT_DISABLED`；
   - Token 重放失效：改密 / 管理员重置密码 / 踢单台设备 / 停用账号后，原 JWT 访问 `/api/auth/me`、`/api/books` 必须立即返回 `401`；
   - 篡改 JWT（`alg: none`、修改 `role: "admin"` 或 `sub`）必须返回 `401 TOKEN_INVALID`；
   - 登录爆破：同 IP 连续 21 次 `POST /api/auth/login` 应触发 `429 TOO_MANY_REQUESTS`。
2. **越权与 IDOR 专项**
   - 垂直越权：用 `demo` 的 JWT 遍历全部 9 个 `/api/admin/*` 端点，全部必须返回 `403 FORBIDDEN`；
   - 水平越权：用 `demo` 尝试 `GET/PATCH/DELETE` 属于 `admin` 的 `notebookId`、`itemId`、`deviceId`，全部必须返回 `404` 且不得修改/泄露他人数据；
   - 管理员自锁防线：系统仅剩 1 名活跃管理员时，`PATCH /api/admin/users/1` 传 `{ status: "disabled" }` 或 `{ role: "member" }` 必须返回 `400 LAST_ADMIN_PROTECTED`。
3. **路径穿越与媒体流 Fuzz**
   - 尝试 `/media/..%2Fpackage.json`、`/media/%2e%2e/%2e%2e/.env`、`/media/..%5c.env`、`/media/bird-kip/audio/001.mp3%00.txt`、`/media/bird-kip/audio/001.json` 必须全部返回 `400/403`；
   - 畸形 Range 头：`Range: bytes=abc-def`、`Range: bytes=999999999-`、`Range: bytes=500-100` 必须返回 `416` 且进程不崩溃。
4. **注入与边界输入**
   - 在 `/api/books?q=`、`/api/dict/:word`、`/api/admin/users?q=` 注入经典 SQLi payload（`' OR '1'='1`、`; DROP TABLE users;--`、`%_` 通配符）验证无报错、无数据泄露；
   - 在 `displayName`、生词本 `name`、`note` 写入 `<script>alert(1)</script>` 与 `<img src=x onerror=alert(1)>`，验证前端严格文本渲染不执行脚本；
   - 发送超 `1mb` JSON 请求体验证返回 `413` 拒绝。
