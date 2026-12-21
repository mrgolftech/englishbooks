# EnglishBooks 安全审计与漏洞扫描日志

- **审计日期**：2026-12-15
- **项目目录**：`E:\agent-space\2026-12\englishbooks`
- **目标服务**：`http://127.0.0.1:4100`（生产单端口模式，`GET /api/health` 返回 `200 {"ok":true,"books":438,"mediaReady":true}`）
- **审计范围**：服务端源码（`server/src/`）、前端源码（`web/src/`、`web/index.html`）、配置文件（`.env`、`.env.example`、`scripts/start-prod.mjs`）、前后端依赖扫描（`npm audit`）、基础黑盒探测与 HTTP 响应头核查
- **测试账号基线**：`admin`（admin / active）、`demo`（member / active）、`member_e2e`（member / disabled）
- **说明**：本文档存放于 `englishbooks/test/` 目录，不污染项目代码库；供开发者逐项核对、修复与回归确认。

---

## 一、总体结论与风险汇总

项目整体安全基线较好：全量 SQL 采用 `better-sqlite3` 参数化绑定（未发现 SQL 注入）、无公开注册入口、RBAC 与 IDOR 隔离完整、前端零 `dangerouslySetInnerHTML`/`innerHTML` 调用、媒体路径穿越校验严密，且前后端 `npm audit` 均为 **0 漏洞**。

本次共发现 **3 项高危**、**5 项中危**、**2 项低危**问题；在公网暴露（如 Cloudflare Tunnel）前，**高危项必须全部修复**，中危项建议本轮一并加固。

| 级别 | 编号 | 问题名称 | 涉及文件 | 修复状态 |
|---|---|---|---|---|
| 高危 | H-1 | 生产环境允许使用默认占位 `JWT_SECRET` 且仅打印警告 | `.env`、`server/src/config.ts`、`server/src/index.ts` | [x] 已修复并验证（代码硬阻断 + `.env` 已换 48B 强密钥；`admin` 密码公网部署前请改密） |
| 高危 | H-2 | 登出或踢出单设备后，同 `device_id` 重登导致旧 JWT 复活 | `server/src/db/schema.ts`、`routes/auth.ts`、`middleware/auth.ts`、`routes/user.ts`、`routes/admin.ts` | [x] 已修复并验证（`devices.session_nonce` + JWT `jti`） |
| 高危 | H-3 | `must_change_password` 仅前端引导，后端未拦截业务 API | `server/src/middleware/auth.ts`、`web/src/App.jsx` | [x] 已修复并验证（后端 `403 PASSWORD_CHANGE_REQUIRED` + 前端锁定 `/settings`） |
| 中危 | M-1 | `trust proxy = 1` 无条件开启，直连场景可伪造 IP 绕过登录限流 | `server/src/config.ts`、`server/src/app.ts`、`server/src/middleware/security.ts` | [x] 已修复并验证（`TRUST_PROXY` 默认 `0` + 账号维度限流） |
| 中危 | M-2 | `GET /api/dict/:word` 重复 `decodeURIComponent` 引发未捕获 500 | `server/src/routes/dict.ts` | [x] 已修复并验证（`/api/dict/%25` 返回 `400 INVALID_WORD`） |
| 中危 | M-3 | `/media/*` 的 `Range` 解析不符合 RFC 7233 且文件流缺少清理 | `server/src/routes/media.ts` | [x] 已修复并验证（`bytes=-` `416`、`bytes=-100` `206` + `error`/`close` 销毁） |
| 中危 | M-4 | 缺失 `Content-Security-Policy` 安全头且暴露 `X-Powered-By: Express` | `server/src/app.ts`、`server/src/middleware/security.ts` | [x] 已修复并验证（禁用 `x-powered-by` + 严格 CSP 实机 0 违规） |
| 中危 | M-5 | 次要限流与输入校验遗漏（外键 500 / 无效 ID / LIKE 通配符） | `server/src/utils/sql.ts`、`routes/auth.ts`、`learning.ts`、`admin.ts`、`books.ts` | [x] 已修复并验证（改密限流、`bookId` 404、正整数 ID/changes、`ESCAPE '\'`） |
| 低危 | L-1 | `jwt.verify` 未显式锁定算法白名单，且 Token 有效期长达 30 天 | `server/src/utils/jwt.ts`、`.env` | [x] 已修复并验证（显式锁定 `HS256`；有效期保持 `.env` 可配置） |
| 低危 | L-2 | 登录接口对不存在用户跳过 bcrypt 计算，存在微弱耗时差异 | `server/src/routes/auth.ts` | [x] 已修复并验证（缺失用户执行固定虚拟哈希比对） |

---

## 二、高危问题详情（公网暴露前必改）

### H-1：默认 `JWT_SECRET` 与默认管理员密码未在生产模式强阻断

- **涉及位置**：
  - `englishbooks/.env`
  - `englishbooks/server/src/config.ts`
  - `englishbooks/server/src/index.ts`
- **审计发现**：
  - 当前 `englishbooks/.env` 直接使用 `.env.example` 中的默认占位密钥 `change-this-to-a-long-random-secret-in-production`；`config.ts` 中亦存在硬编码开发回退密钥 `englishbooks-dev-secret-change-in-prod`。
  - `server/src/index.ts` 在 `NODE_ENV=production` 检测到占位密钥时仅打印 `console.warn`，未阻断服务启动。
  - 文档中记录当前存在未加额外访问控制的公网 Cloudflare Quick Tunnel。
- **安全影响**：
  - 任何获知仓库默认密钥的外部攻击者均可离线签发任意用户（包括管理员）的有效 JWT，直接接管后台。
- **修复建议**：
  1. 在 `server/src/index.ts` 中将生产模式弱密钥/默认占位密钥或长度不足 32 字节的检查改为硬失败（直接 `process.exit(1)` 拒绝启动）。
  2. 立即为 `.env` 生成随机强密钥（例如 `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`），并修改默认 `admin` 密码。
- **核对项**：
  - [ ] 生产模式使用默认/弱 `JWT_SECRET` 时服务拒绝启动
  - [ ] 部署环境已替换为随机强密钥并修改默认管理员密码

### H-2：单设备登出或强踢后，同 `device_id` 重登导致旧 JWT 复活（Session Revocation Bypass）

- **涉及位置**：
  - `englishbooks/server/src/routes/auth.ts`（`POST /api/auth/login`、`POST /api/auth/logout`）
  - `englishbooks/server/src/middleware/auth.ts`（`requireAuth`）
  - `englishbooks/server/src/routes/user.ts`（`DELETE /api/user/devices/:deviceId`）
  - `englishbooks/web/src/api/client.js`（`eb_device_id` 长期存于 `localStorage`）
- **审计发现**：
  - `POST /api/auth/logout` 与单设备踢出仅设置 `devices.revoked_at = datetime('now')`，不递增 `users.token_version`。
  - `POST /api/auth/login` 写入设备记录时使用 `ON CONFLICT(user_id, device_id) DO UPDATE SET ..., revoked_at = NULL`。
  - 由于同一浏览器会复用 `localStorage` 中的 `eb_device_id`，用户登出或被踢出单设备后一旦在同一设备重新登录，`revoked_at` 会被重新清空，导致先前已注销或泄露的旧 JWT（其 `sub`、`tv`、`did` 均未变化）重新通过 `requireAuth` 校验。
- **安全影响**：
  - 单设备登出与管理员单设备强踢无法永久作废旧 Token，存在会话复活风险。
- **修复建议**：
  - 在 `devices` 表增加 `session_nonce TEXT`（或 `session_version INTEGER`）字段；每次 `POST /api/auth/login` 生成新的随机 `jti` 写入 `devices` 与 JWT 载荷；`requireAuth` 增加校验 `device.session_nonce === payload.jti`。
- **核对项**：
  - [ ] 登出/踢出单设备后，原 `device_id` 再次登录时旧 JWT 仍返回 `401`

### H-3：`must_change_password` 仅前端引导，后端未强制拦截业务 API

- **涉及位置**：
  - `englishbooks/server/src/middleware/auth.ts`
  - `englishbooks/server/src/routes/auth.ts`
  - `englishbooks/server/src/routes/admin.ts`
- **审计发现**：
  - 管理员创建用户或重置密码时会设置 `must_change_password = 1`，但 `requireAuth` 仅将其透传到 `req.authUser.mustChangePassword`，服务端没有任何接口阻断该状态下的业务调用，强制改密完全依赖前端 `Login.jsx` 路由跳转。
- **安全影响**：
  - 需强制改密的账号可直接携带 JWT 调用书架、词典、学习甚至管理接口，绕过初始密码修改策略。
- **修复建议**：
  - 在认证中间件中增加强制校验：当 `req.authUser.mustChangePassword === true` 时，仅放行 `/api/auth/me`、`/api/auth/password`、`/api/auth/logout`，其余接口统一返回 `403 PASSWORD_CHANGE_REQUIRED`。
- **核对项**：
  - [ ] `must_change_password = 1` 的用户调用业务接口被后端返回 `403 PASSWORD_CHANGE_REQUIRED`
  - [ ] 修改密码后状态清零并恢复正常访问

---

## 三、中危问题详情（建议本轮一并加固）

### M-1：`trust proxy = 1` 无条件开启，直连场景可伪造 IP 绕过登录限流

- **涉及位置**：`englishbooks/server/src/app.ts`（`app.set('trust proxy', 1)`）、`englishbooks/server/src/middleware/security.ts`
- **审计发现**：
  - 服务无条件信任一层代理头。当服务以单端口直连暴露（非受信任反代前置）时，客户端可随意伪造 `X-Forwarded-For` 请求头改变 Express 解析的 `req.ip`。
- **安全影响**：
  - 攻击者可绕过 `/api/auth/login` 的 `express-rate-limit`（15 分钟 20 次/IP）进行口令爆破，并可伪造 `devices.ip_address` 审计记录。
- **修复建议**：
  - 通过环境变量控制（如 `TRUST_PROXY=0` 默认关闭，仅在确认部署于受信任 Nginx/Cloudflare 后时设为 `1` 或受信任网段）；登录限流建议补充按 `username` 维度的防爆破计数。
- **核对项**：
  - [ ] `trust proxy` 改为可配置，直连默认不信任外部 `X-Forwarded-For`

### M-2：`GET /api/dict/:word` 重复 `decodeURIComponent` 引发未捕获 500

- **涉及位置**：`englishbooks/server/src/routes/dict.ts`（第 34 行）
- **审计发现**：
  - Express 已对路由参数 `req.params.word` 自动执行一次 URL 解码，代码中再次调用 `decodeURIComponent(String(req.params.word || ''))` 且未包裹 `try/catch`。
  - 请求含 `%` 的路径参数（例如 `/api/dict/%25`）时抛出 `URIError`，返回 `500 INTERNAL_ERROR` 并写入服务端错误日志。
- **修复建议**：
  - 移除重复的 `decodeURIComponent` 调用，或添加 `try/catch` 将解码失败统一转为 `AppError(400, 'INVALID_WORD', '请提供有效单词')`。
- **核对项**：
  - [ ] 请求 `/api/dict/%25` 返回 `400 INVALID_WORD` 而非 `500`

### M-3：`/media/*` 的 `Range` 解析不符合 RFC 7233 且文件流缺少生命周期清理

- **涉及位置**：`englishbooks/server/src/routes/media.ts`（第 56–75 行）
- **审计发现**：
  - 正则 `/^bytes=(\d*)-(\d*)$/` 在 `m[1]` 为空时默认 `start = 0`，实测表现：
    - `Range: bytes=-` 返回 `206` 全量内容（规范应返回 `416`）；
    - `Range: bytes=-100` 返回 `0-100` 共 101 字节（规范为后缀范围，应返回文件末尾 100 字节）。
  - `fs.createReadStream(...).pipe(res)` 未监听 `stream.on('error', ...)` 与 `res.on('close', () => stream.destroy())`，客户端中途断开时可能延迟释放文件句柄。
- **修复建议**：
  - 若 `!m[1] && !m[2]` 直接返回 `416`；若仅 `!m[1]` 按后缀长度计算 `start = Math.max(0, fileSize - Number(m[2]))`、`end = fileSize - 1`；为 `ReadStream` 绑定错误监听与 `res.on('close')` 销毁逻辑。
- **核对项**：
  - [ ] `Range: bytes=-` 返回 `416`
  - [ ] `Range: bytes=-100` 正确返回末尾 100 字节
  - [ ] 文件流已补充 `error` 和 `close` 清理

### M-4：缺失 `Content-Security-Policy` 安全头且暴露 `X-Powered-By: Express`

- **涉及位置**：`englishbooks/server/src/app.ts`、`englishbooks/server/src/middleware/security.ts`
- **审计发现**：
  - 实测 `GET /api/health` 响应头包含 `X-Powered-By: Express`，且未返回 `Content-Security-Policy`。
  - 当前前端将 JWT 存于 `localStorage('eb_auth_token')`，缺失 CSP 会降低对潜在 XSS 的纵深防御能力。
- **修复建议**：
  - 在 `app.ts` 增加 `app.disable('x-powered-by')`。
  - 在 `securityHeaders` 中添加严格的 `Content-Security-Policy`（如 `default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'self'`，按需放行内联样式或媒体源）；公网 HTTPS 反代层补充 `Strict-Transport-Security`。
- **核对项**：
  - [ ] 响应头不再返回 `X-Powered-By`
  - [ ] 已下发 `Content-Security-Policy` 且不影响前端正常功能

### M-5：次要限流与输入校验遗漏

- **涉及位置**：
  - `englishbooks/server/src/routes/auth.ts`（`PUT /api/auth/password`）
  - `englishbooks/server/src/routes/learning.ts`（`POST /api/user/notebooks/:id/items`）
  - `englishbooks/server/src/routes/admin.ts`（`:id` 参数解析与 `DELETE /api/admin/users/:id/devices/:deviceId`）
  - `englishbooks/server/src/routes/books.ts`、`englishbooks/server/src/routes/admin.ts`（`LIKE` 模糊查询）
- **审计发现与修复建议**：
  1. **改密接口无限流**：`PUT /api/auth/password` 未配置速率限制，建议补充限流防止本地凭证被窃后的暴力尝试旧密码。
  2. **无效 `bookId` 触发外键 500**：`POST /api/user/notebooks/:id/items` 未预先检查 `bookId` 是否存在于 `books` 表，传入不存在的 `bookId` 会因 SQLite 外键约束抛异常返回 `500`，应预校验并返回 `404 BOOK_NOT_FOUND`。
  3. **管理接口 ID 校验与误记审计日志**：`admin.ts` 中未校验 `Number.isInteger(targetId) && targetId > 0`；`DELETE /api/admin/users/:id/devices/:deviceId` 在目标用户/设备不存在时仍返回 `200` 并写入 `admin_audit_logs`，建议校验目标存在性及 `info.changes`。
  4. **`LIKE` 通配符未转义**：`books.ts` 与 `admin.ts` 的 `LIKE ?` 查询未对 `%`、`_` 做 `ESCAPE '\'` 转义，建议规范化转义。
- **核对项**：
  - [ ] `PUT /api/auth/password` 已接入限流
  - [ ] 添加生词传入无效 `bookId` 返回 `404` 而非 `500`
  - [ ] 管理接口校验正整数 ID 并在目标不存在时返回 `404`
  - [ ] `LIKE` 查询已转义 `%` / `_`

---

## 四、低危与加固建议

### L-1：`jwt.verify` 算法白名单与 Token 有效期
- **位置**：`englishbooks/server/src/utils/jwt.ts`、`.env`
- **建议**：在 `jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })` 中显式锁定算法白名单；视实际使用场景评估是否将默认 `30d` 有效期缩短或引入 Refresh 机制。

### L-2：登录接口用户存在性耗时差异
- **位置**：`englishbooks/server/src/routes/auth.ts`
- **建议**：虽然响应码已统一避免预认证用户枚举，但 `!user` 分支跳过 `bcrypt.compareSync` 仍存在微弱计时差异；可在 `!user` 时对固定虚拟哈希执行一次 `bcrypt.compareSync` 以消除耗时差。

---

## 五、正向核验通过项（已确认安全）

| 检查项 | 验证结果 | 说明 |
|---|---|---|
| 依赖漏洞扫描 | 通过 | `server/` 与 `web/` 执行 `npm audit` 均为 `0` 漏洞 |
| SQL 注入审计 | 通过 | 全量查询使用 `better-sqlite3` 参数绑定；动态 SQL 仅限内部受控白名单 |
| 公开注册控制 | 通过 | `POST /api/auth/register` 返回 `404 NOT_FOUND` |
| 停用账号拦截 | 通过 | `member_e2e` 登录返回 `403 ACCOUNT_DISABLED` |
| JWT 篡改防护 | 通过 | `alg: none` 与篡改 `role` 的 Token 均返回 `401 TOKEN_INVALID` |
| 垂直越权防护 | 通过 | 普通账号 `demo` 遍历全部 9 个 `/api/admin/*` 端点均返回 `403 FORBIDDEN` |
| 水平越权（IDOR） | 通过 | `demo` 访问/修改/删除 `admin` 的生词本与设备均返回 `404` |
| 媒体路径穿越防护 | 通过 | `..%2F`、`%2e%2e`、`..%5c`、`C:/Windows/win.ini`、`%00` 返回 `403 FORBIDDEN_PATH`；`.json` 返回 `403 UNSUPPORTED_MEDIA`；非法编码 `%E0%A4%A` 返回 `400 BAD_PATH` |
| 前端 XSS 面审计 | 通过 | 全前端源码零 `dangerouslySetInnerHTML`、`innerHTML`、`outerHTML`、`document.write`、`eval`、`new Function` |

### 已知设计边界（非漏洞，已按文档确认）
1. `/media/*` 为公开只读静态资源（供 `<img>` / `<audio>` 直连），仅包含白名单后缀的成品绘本媒体，不含用户私有数据。
2. JWT 存放于 `localStorage('eb_auth_token')` 为已知架构取舍，修复 M-4 补充 CSP 后可进一步提升纵深防护。

---

## 六、回归验证建议

建议开发者在完成修复后：
1. 在 `englishbooks/server/tests/` 的隔离临时 SQLite 测试套件中，为 **H-1 / H-2 / H-3 / M-2 / M-3 / M-5** 补充自动化安全回归用例；
2. 执行 `npm run verify:all` 确认前后端构建、Lint 与 API 集成测试全量通过。
