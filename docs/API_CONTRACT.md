# EnglishBooks REST API 契约文档（完整版 · 供联调 / 黑盒测试 / 漏洞扫描）

> 更新时间：2026-12-15（同步至 Phase 6 生产终态，共 39 个路由端点）  
> 本地单端口基地址：`http://127.0.0.1:4100`  
> 认证请求头：`Authorization: Bearer <JWT>`  
> 请求体上限：`express.json({ limit: '1mb' })`  
> 统一错误体：`{ "error": { "code": "ERROR_CODE", "message": "中文错误提示" } }`

## 0. 认证机制、限流与全局响应头
- **JWT 载荷**：`{ sub: number(userId), role: "admin"|"member", tv: number(token_version), did: string(device_id), jti: string(session_nonce), iat, exp }`，算法严格锁定 `HS256`，默认有效期 `30d`。
- **实时双层校验（`requireAuth`）**：每次请求均查 SQLite 验证 `users.status === 'active'`、`users.token_version === tv`、`devices.revoked_at IS NULL` 且 `devices.session_nonce === jti`（防止同 `device_id` 重登复活旧 Token）。
- **强制改密拦截**：当 `must_change_password = 1` 时，后端仅放行 `GET /api/auth/me`、`PUT /api/auth/password`、`POST /api/auth/logout`、`GET /api/user/devices`，其余接口统一返回 `403 PASSWORD_CHANGE_REQUIRED`。
- **限流**：`POST /api/auth/login` 限制 **15 分钟 20 次/IP + 15 次/账号**；`PUT /api/auth/password` 限制 **15 分钟 10 次/账号**（超限返回 `429 TOO_MANY_REQUESTS`）；`TRUST_PROXY` 默认关闭（`0`），前置受信任反代时按需配置。
- **安全响应头**：已禁用 `X-Powered-By`；统一下发 `Content-Security-Policy`、`X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN`、`Referrer-Policy: strict-origin-when-cross-origin`、`X-Permitted-Cross-Domain-Policies: none`、`Permissions-Policy: camera=(), microphone=(), geolocation=()`。
- **并发终端数管控（LRU）**：全局默认 `MAX_ACTIVE_DEVICES=3`（`0` 表示不限制），支持管理员按用户设置 `maxDevices` 独立覆盖；超限时按 `last_seen_at ASC` 自动淘汰最久未活跃设备（清空 `session_nonce` 与写入 `revoked_at`），被淘汰端下次请求立即 `401`。
- **零公开注册**：`POST /api/auth/register` 未定义，返回 `404 NOT_FOUND`。

## 1. 健康检查与认证模块（6 个端点）
| 方法 | 路径 | 权限 | 请求参数（Body / Query） | 成功响应与关键状态码 |
|---|---|---|---|---|
| `GET` | `/api/health` | 公开 | 无 | `200 { ok, books: 438, mediaReady }` |
| `POST` | `/api/auth/login` | 公开(限流) | `{ username, password, deviceId?, deviceName?, deviceType?("phone"\|"tablet"\|"desktop") }` | `200 { token, deviceId, maxDevices, evictedDevices, user }`；`400/401/403/429` |
| `POST` | `/api/auth/logout` | 登录 | 无 | `200 { ok: true }`（撤销当前 `device_id`） |
| `GET` | `/api/auth/me` | 登录 | 无 | `200 { user, defaultNotebookId, preferences }` |
| `PUT` | `/api/auth/profile` | 登录 | `{ displayName: string(1..40) }` | `200 { ok: true, displayName }` |
| `PUT` | `/api/auth/password` | 登录 | `{ currentPassword, newPassword(6..72) }` | `200 { ok: true, token }`（递增 `token_version` 下线他端并签发新 token） |

## 2. 绘本内容与离线词典模块（4 个端点）
| 方法 | 路径 | 权限 | 请求参数（Query / Param） | 成功响应与关键状态码 |
|---|---|---|---|---|
| `GET` | `/api/series` | 登录 | 无 | `200 { series: [...] }`（6 套系列及个人已读/已完成数） |
| `GET` | `/api/books` | 登录 | `?series=all\|slug&q=&status=all\|unread\|reading\|completed\|favorite&page=1&limit=24(1..100)` | `200 { page, limit, total, totalPages, items }` |
| `GET` | `/api/books/:id` | 登录 | `:id` 如 `bird-kip-001` | `200 { book, pages, animCaptions, contextPatches, progress }`；`404 BOOK_NOT_FOUND` |
| `GET` | `/api/dict/:word` | 登录 | `:word`，可选 `?bookId=&pageNo=` | `200 { query, matchedWord, found, entry, contextPatch, pageClip, savedItem }` |

## 3. 用户同步、收藏与设备管理模块（11 个端点）
| 方法 | 路径 | 权限 | 请求参数（Body / Query） | 成功响应与说明 |
|---|---|---|---|---|
| `GET` | `/api/user/preferences` | 登录 | 无 | `200 { preferences }` |
| `PUT` | `/api/user/preferences` | 登录 | `{ theme?, layoutMode?, captionMode?, defaultTrack?, playbackRate?(0.5..2.0), autoTurnPage?, coverStyle? }` | `200 { preferences }`（非法枚举值忽略回退旧值） |
| `GET` | `/api/user/progress/:bookId` | 登录 | `:bookId` | `200 { progress \| null }` |
| `PUT` | `/api/user/progress/:bookId` | 登录 | `{ lastPage?, lastTrack?("dub"\|"anim"), lastPositionSec?, completed?, addDurationSec?(0..3600) }` | `200 { progress }`；`404 BOOK_NOT_FOUND` |
| `GET` | `/api/user/recent` | 登录 | `?limit=10(1..30)` | `200 { items }` |
| `GET` | `/api/user/stats` | 登录 | 无 | `200 { stats }`（已读/读完/时长/收藏/生词/待复习/总复习/活跃天） |
| `GET` | `/api/user/favorites` | 登录 | 无 | `200 { items }` |
| `POST` | `/api/user/favorites/:bookId` | 登录 | `:bookId` | `201 { ok: true, bookId }`；`404 BOOK_NOT_FOUND` |
| `DELETE` | `/api/user/favorites/:bookId` | 登录 | `:bookId` | `200 { ok: true }` |
| `GET` | `/api/user/devices` | 登录 | 无 | `200 { devices }`（仅未撤销设备，含 `isCurrent`） |
| `DELETE` | `/api/user/devices/:deviceId` | 登录 | `:deviceId` | `200 { ok: true }`；`404 DEVICE_NOT_FOUND` |

## 4. 生词本与 SM-2 间隔复习模块（9 个端点）
| 方法 | 路径 | 权限 | 请求参数（Body / Query） | 成功响应与说明 |
|---|---|---|---|---|
| `GET` | `/api/user/notebooks` | 登录 | 无 | `200 { notebooks }`（含各本 `itemCount`） |
| `POST` | `/api/user/notebooks` | 登录 | `{ name: string(1..40) }` | `201 { notebook }` |
| `PATCH` | `/api/user/notebooks/:id` | 登录 | `{ name: string(1..40) }` | `200 { ok: true, name }`（仅本人名下） |
| `DELETE` | `/api/user/notebooks/:id` | 登录 | `:id` | `200 { ok: true }`；默认本返回 `400 CANNOT_DELETE_DEFAULT` |
| `GET` | `/api/user/notebooks/:id/items` | 登录 | `:id` | `200 { notebook, items }`（含出处与复习状态） |
| `POST` | `/api/user/notebooks/:id/items` | 登录 | `{ word(1..64), ipa?, zh?, bookId?, pageNo?, contextSentence?, note? }` | `201 { ok: true, id, word }`（自动初始化 `review_states`） |
| `DELETE` | `/api/user/notebooks/:id/items/:itemId` | 登录 | `:id`, `:itemId` | `200 { ok: true }` |
| `GET` | `/api/user/review/due` | 登录 | `?limit=20(1..50)` | `200 { due }`（`next_review_at <= datetime('now')`） |
| `POST` | `/api/user/review/submit` | 登录 | `{ word, rating: "again"\|"hard"\|"good"\|"easy" }` | `200 { state }`（SM-2 调度并写 `review_logs`） |

## 5. 管理员后台模块（9 个端点，全部需 `requireAuth + requireAdmin`）
> 非 `admin` 角色访问以下任意端点均返回 `403 FORBIDDEN`。

| 方法 | 路径 | 请求参数（Body / Query） | 成功响应与关键约束 |
|---|---|---|---|
| `GET` | `/api/admin/overview` | 无 | `200 { overview }`（账号/在线设备/绘本/阅读/生词汇总） |
| `GET` | `/api/admin/users` | `?q=&status=all\|active\|disabled&role=all\|admin\|member` | `200 { users }`（含 `activeDevices`、`booksRead`） |
| `POST` | `/api/admin/users` | `{ username(/^[a-zA-Z0-9_.-]{3,32}$/), password(6..72), displayName?, role?("admin"\|"member"), maxDevices?(null\|0..50), mustChangePassword? }` | `201 { user }`；重名返回 `409 USERNAME_EXISTS`；写审计日志 |
| `PATCH` | `/api/admin/users/:id` | `{ displayName?, role?, status?("active"\|"disabled"), maxDevices?(null\|0..50) }` | `200 { user, evictedDevices }`；禁止停用/降级最后活跃管理员（`400 LAST_ADMIN_PROTECTED`）；调低 `maxDevices` 时立即按 LRU 裁剪超出设备 |
| `POST` | `/api/admin/users/:id/reset-password` | `{ newPassword(6..72), mustChangePassword?(default true) }` | `200 { ok: true }`；递增 `token_version` 并下线全部设备；写审计日志 |
| `GET` | `/api/admin/users/:id/devices` | `:id` | `200 { devices }`（含历史已撤销设备） |
| `DELETE` | `/api/admin/users/:id/devices/:deviceId` | `:deviceId` 可为单设备 ID 或 `all` | `200 { ok: true }`；`all` 同时递增 `token_version`；写审计日志 |
| `GET` | `/api/admin/audit-logs` | `?limit=30(1..100)` | `200 { logs }`（倒序审计流水） |
| `GET` | `/api/admin/content-health` | 无 | `200 { health }`（DB 统计 + 媒体物理抽检缺失数） |

## 6. 静态媒体流（1 个通配端点）
- `GET /media/*`（**公开只读**，供 `<img>` / `<audio>` 直连）：
  - **路径防御**：拒绝非法 URL 编码（`400 BAD_PATH`）、空字节 `\0`、`..`、反斜杠 `\` 及 `path.resolve` 越界（`403 FORBIDDEN_PATH`）。
  - **扩展名白名单**：仅放行 `.webp`、`.jpg`、`.jpeg`、`.png`、`.mp3`、`.wav`、`.srt`（其余 `403 UNSUPPORTED_MEDIA`）。
  - **Range 与缓存**：支持 `Range: bytes=start-end` → `206 Partial Content` + `Content-Range` + `Accept-Ranges: bytes`；越界或畸形 Range 返回 `416`；统一附带 `Cache-Control: public, max-age=31536000, immutable`。

## 7. 标准错误码速查
| HTTP | `error.code` | 触发场景 |
|---|---|---|
| `400` | `INVALID_INPUT` / `INVALID_ID` / `INVALID_USERNAME` / `WEAK_PASSWORD` / `WRONG_PASSWORD` / `INVALID_WORD` / `CANNOT_DELETE_DEFAULT` / `LAST_ADMIN_PROTECTED` / `BAD_PATH` | 参数校验失败或业务规则拦截 |
| `401` | `UNAUTHORIZED` / `TOKEN_INVALID` / `ACCOUNT_DISABLED` / `TOKEN_REVOKED` / `DEVICE_REVOKED` / `INVALID_CREDENTIALS` | 未登录、JWT 无效、改密/停用/踢设备后旧凭证重放 |
| `403` | `FORBIDDEN` / `PASSWORD_CHANGE_REQUIRED` / `ACCOUNT_DISABLED` / `FORBIDDEN_PATH` / `UNSUPPORTED_MEDIA` | 非管理员访问后台、未完成强制改密、停用账号登录、媒体路径穿越或非白名单后缀 |
| `404` | `NOT_FOUND` / `BOOK_NOT_FOUND` / `NOTEBOOK_NOT_FOUND` / `USER_NOT_FOUND` / `DEVICE_NOT_FOUND` / `MEDIA_NOT_FOUND` | 未定义路由（含 `/api/auth/register`）或资源不存在 |
| `409` | `USERNAME_EXISTS` | 管理员创建重复用户名 |
| `416` | (空体) | 媒体 `Range` 头畸形或超出文件长度 |
| `429` | `TOO_MANY_REQUESTS` | `/api/auth/login` 15 分钟内超 20 次 |
