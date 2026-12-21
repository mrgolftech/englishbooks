# EnglishBooks 有声绘本馆

面向手机、平板、电脑三端自适应的全栈分级英语绘本有声书平台，内置 6 套 438 册分级绘本、双音轨同步朗读、离线词典与语境补丁、生词本、SM-2 间隔复习与管理员受控账号后台。

## 核心特性
- **三端原生级自适应**：
  - 电脑端（`>=1200px`）：可折叠侧栏、5–6 列书架、精装双页对开 + 常驻右侧词句精讲栏、全键盘快捷键（`←/→`、`Space`、`R`、`1/2/3`、`S`、`F`、`Esc`）。
  - 平板端（`768–1199px`）：68px 窄图标栏、竖屏单页大图 / 横屏默认双页对开（Spread）+ 抽屉精讲。
  - 手机端（`<768px` 或短边 `<540px`）：底部固定 4 Tab 栏、2 列书架、竖屏上图下字 / 横屏左图右字幕、一键全屏沉浸模式（兼容安卓原生 Fullscreen API 与 iOS Safari 沉浸降级）。
- **高质量绘本阅读器**：
  - 纯旁白（豆包 TTS）+ 动画原声双音轨无缝切换、HTTP `Range 206` 精准跳转、自动翻页/单页停播、0.75×–1.25× 语速、无对齐册与无声页优雅降级、Space Patrol 17:12 印刷封面切换。
  - 英文正文任意点词查音标/中文/离线美音与原声切词，优先命中 60 条本页语境补丁，支持一键加入生词本。
- **学习闭环与受控账号体系**：
  - 收藏、多生词本、SM-2 间隔复习、跨端阅读进度/偏好/时长统计。
  - **仅管理员后台创建账号**（零公开注册）；`JWT + token_version + devices.revoked_at` 双层实时校验，改密、停用或踢出设备即时 `401` 下线。
- **完全自包含**：10,135 个纯成品媒体文件独立归档于 `media/`，SQLite（`better-sqlite3` WAL 模式）落盘于 `data/englishbooks.db`。

## 目录结构
```text
englishbooks/
├── docs/
│   ├── TECHNICAL_PLAN.md        # 系统架构设计与终态变更记录（v1.1）
│   ├── API_CONTRACT.md          # 全部 39 个 API 与媒体端点契约及错误码速查
│   ├── TESTING_AND_SECURITY.md  # 本机测试服务、测试账号、白盒审计地图与黑盒漏洞扫描指南
│   └── DEPLOYMENT.md            # Docker 生产部署、双 VPS 反代与持续升级 SOP
├── scripts/           # archive-media.ts / import-books.ts / verify-phase1.ts / start-prod.mjs
├── media/             # 10,135 个纯成品图片与音频（不进 Git）
├── data/              # englishbooks.db SQLite 数据库（不进 Git）
├── server/            # Express + TypeScript + better-sqlite3 后端与单端口托管
└── web/               # React 19 + React Router 7 + Vite 前端
```

## 快速启动

### 1. 首次初始化（依赖 + 媒体归档 + 数据入库 + 初始管理员）
```bash
cp .env.example .env          # 生产部署请务必修改 JWT_SECRET 与 ADMIN_PASSWORD
npm run install:all
npm run archive:media         # 从 ../FivePictureBooks 精准归档 10,135 个纯成品媒体
npm run import:books          # 写入 6 套 438 册绘本、词典与补丁到 data/englishbooks.db
npm run server:seed           # 幂等创建初始管理员账号
```

### 2. 开发模式（热更新）
```bash
# 终端 1：启动后端 API（4100）
npm run server:dev
# 终端 2：启动 Vite 前端（5173，自动代理 /api 与 /media）
npm run web:dev
```

### 3. 生产单端口模式（推荐日常与局域网使用）
```bash
npm run build                 # 编译后端 TS 并打包前端至 web/dist
npm run start:prod            # 单端口 4100 同源托管页面 + API + 媒体流
```
启动后会直接打印本机地址（`http://127.0.0.1:4100`）与局域网地址（`http://<LAN_IP>:4100`），同 Wi-Fi 下的手机和平板浏览器直接打开即可使用。

### 4. Docker 部署（推荐 VPS / 生产环境）
镜像仅包含前后端运行产物，不包含 `media/` 静态媒体与 `data/` 数据库，部署时通过挂载卷注入：
```bash
cp .env.example .env          # 修改强 JWT_SECRET，反代场景设置 TRUST_PROXY=1
docker pull ghcr.io/mrgolftech/englishbooks:v0.1
docker compose up -d
```
默认将宿主机 `./data` 挂载至 `/app/data`（必须挂整个目录以兼容 SQLite WAL），并将 `./media` 只读挂载至 `/app/media:ro`。

## 外网访问与反向代理

### 方式 A：Cloudflare Tunnel（免公网 IP）
```bash
# 若代理网络拦截 UDP QUIC 7844 端口，请显式指定 --protocol http2
cloudflared tunnel --protocol http2 --url http://127.0.0.1:4100
```

### 方式 B：Linux VPS + Nginx / Nginx Proxy Manager
反向代理至 `127.0.0.1:4100` 时，务必保留 `Range` 头与关闭响应缓冲，以保证移动端音频拖动和按页跳转毫秒级响应：
```nginx
location / {
    proxy_pass http://127.0.0.1:4100;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Range $http_range;
    proxy_set_header If-Range $http_if_range;
    proxy_buffering off;
}
```

## 全量回归验证命令
```bash
npm run verify:all
```
依次校验：媒体归档与 DB 完整性（Phase 1）→ 后端 `typecheck` / `build` / 隔离库集成测试 → 前端 `lint` / `build`。

## 生产安全与维护清单
1. 公网部署前，务必在 `.env` 中替换随机强 `JWT_SECRET`，并登录管理员账号修改默认密码。
2. 所有新成员账号在 `/admin` 后台统一创建，离开家庭设备时可在「管理后台 → 设备」中一键强踢。
3. 用户阅读进度、生词本与复习记录全部集中在 `data/englishbooks.db`，定期备份该文件即可无损迁移。
