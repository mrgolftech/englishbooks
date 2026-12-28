# EnglishBooks 生产部署与持续升级手册

本文档记录 EnglishBooks 从代码发布、Docker 镜像自动构建到香港节点 `yt`（同机 NPM 反代 + 本地容器与媒体）上线与后续滚动升级的标准流程。

> **安全约定**：本文档属于公开仓库，严禁写入任何真实服务器密码、SSH 私钥、公网 IP 或生产 `JWT_SECRET`。实际运维连接信息统一保存在本机受控运维配置中。

---

## 1. 生产部署拓扑

```text
手机 / 平板 / 电脑 (HTTPS)
        │
        ▼
  香港节点 yt (Nginx Proxy Manager · host 网络)
  - 泛域名 Let's Encrypt HTTPS 证书（huiben.1616516.xyz）
  - 透传 Range / If-Range，关闭 proxy_buffering
  - 关闭 block_exploits（避免英文查词如 select/union 误报 403）
  - 关闭 caching_enabled（避免干扰音频 Range 206 拖动）
        │  本地回环 HTTP 127.0.0.1:4100（不对外暴露 4100 端口）
        ▼
  同机 Docker 容器：englishbooks
  - 镜像：ghcr.io/mrgolftech/englishbooks:<version>（linux/amd64，约 28 MiB 常驻内存）
  - 挂载卷：/root/englishbooks/data  -> /app/data      (RW，含 `englishbooks.db` + `courses.db` 75 MB)
  - 挂载卷：/root/englishbooks/media -> /app/media:ro  (RO，10,298 个静态媒体文件，约 1.53 GB)
  - 课程媒体模式：`COURSE_MEDIA_MODE=cdn`（线上直连 CDN，支持 `/admin` 实时切换与探活）
```

代码与镜像发布链路：
```text
本地开发 + npm run verify:all
   ──► git push origin main & vX.Y tag
   ──► GitHub Actions (.github/workflows/release-docker.yml)
         1) verify: server typecheck/build + web lint/build
         2) docker: 构建镜像 + 容器 /api/health 冒烟测试 + 推送 GHCR (:vX.Y & :latest)
         3) release: 自动创建 GitHub Release vX.Y
   ──► 生产节点 yt: docker compose pull && docker compose up -d（秒级无缝升级）
```

---

## 2. 首次部署流程（生产节点 `yt` 同机部署）

### 2.1 在生产节点 `yt` 初始化目录与配置
```bash
mkdir -p /root/englishbooks/data /root/englishbooks/media
cd /root/englishbooks

# 1) 生成强随机 48 字节 JWT_SECRET 并写入 .env
JWT="$(openssl rand -hex 48)"
cat > .env <<EOF
PORT=4100
HOST=0.0.0.0
NODE_ENV=production
TRUST_PROXY=1
MAX_ACTIVE_DEVICES=3
DB_PATH=/app/data/englishbooks.db
MEDIA_DIR=/app/media
JWT_SECRET=${JWT}
JWT_EXPIRES_IN=30d
CORS_ORIGIN=https://<你的域名>
ADMIN_USERNAME=admin
EOF
chmod 600 .env
```

`docker-compose.yml` 模板（限制内存上限 300 MB，保护 2 GB 小内存 VPS）：
```yaml
services:
  englishbooks:
    image: ghcr.io/mrgolftech/englishbooks:v0.1
    container_name: englishbooks
    restart: unless-stopped
    mem_limit: 300m
    ports:
      - "127.0.0.1:4100:4100"
    env_file:
      - .env
    environment:
      NODE_ENV: production
      HOST: 0.0.0.0
      PORT: 4100
      DB_PATH: /app/data/englishbooks.db
      MEDIA_DIR: /app/media
    volumes:
      - ./data:/app/data
      - ./media:/app/media:ro
```

### 2.2 同步数据库热备与 `media/` 静态资源
1. **数据库热备**（避免直接拷贝正在写入的 WAL 库）：
   ```bash
   python -c "import sqlite3; s=sqlite3.connect('data/englishbooks.db'); d=sqlite3.connect('englishbooks-deploy.db'); s.backup(d); d.close(); s.close()"
   ```
   上传为 `yt:/root/englishbooks/data/englishbooks.db`，并确保目标目录无残留旧 `-wal` / `-shm` 文件。
2. **静态媒体流式传输**（10,135 个文件约 1.53 GB）：
   - 建议使用 `rsync` 或按子目录分片 `tar -cf - <subdir> | ssh ... 'tar -xf - -C /root/englishbooks/media'` 传输，避免逐文件 SFTP 往返耗时；`.webp` / `.mp3` 已压缩，无需额外 gzip。
   - 传完后校验文件数：`find /root/englishbooks/media -type f | wc -l`（应为 `10135`）。

### 2.3 拉取镜像并启动容器
```bash
cd /root/englishbooks
docker compose pull
docker compose up -d
docker ps --filter name=englishbooks
curl -fsS http://127.0.0.1:4100/api/health
curl -sS -I -H "Range: bytes=0-1023" http://127.0.0.1:4100/media/animation-audio/bird-kip/001.mp3 | head -n 5
```
确认返回 `{"ok":true,"books":438,"mediaReady":true}` 与 `HTTP/1.1 206 Partial Content`。

### 2.4 在同机 `yt` 的 Nginx Proxy Manager 配置代理
1. 验证本地回环连通性：`curl -fsS http://127.0.0.1:4100/api/health`。
2. 在 NPM 中配置目标域名（如 `huiben.1616516.xyz`）：
   - **Forward Hostname / IP**：`127.0.0.1`（NPM 为 `host` 网络），**Forward Port**：`4100`，**Scheme**：`http`
   - **SSL**：选择对应泛域名证书，开启 Force SSL / HTTP/2 / HSTS / Websockets Support
   - **Cache Assets**：**关闭**（`caching_enabled = 0`，避免代理缓存干扰音频 `Range 206`）
   - **Block Common Exploits**：**关闭**（`block_exploits = 0`，避免点查 `select`/`union`/`script` 等英文词时被 WAF 误拦 403）
   - **Advanced 自定义配置**：
     ```nginx
     proxy_set_header Range $http_range;
     proxy_set_header If-Range $http_if_range;
     proxy_buffering off;
     proxy_read_timeout 120s;
     ```
3. 校验公网验收：`curl -fsS https://<你的域名>/api/health` 及带 `Range: bytes=0-1023` 请求音频返回 `206`。

---

## 3. 后续更新修复与自动同步部署 SOP

### 场景 A：纯前后端代码更新（最常见，无需重传媒体）
1. **本地修改并全量回归**：
   ```bash
   npm run verify:all
   ```
2. **提交代码并打新版本标签触发 CI/CD**：
   ```bash
   git add -A
   git commit -m "fix/feat: <本次变更说明>"
   git push origin main
   git tag -a v0.2 -m "Release V0.2"
   git push origin v0.2
   ```
3. **确认 GitHub Actions 全绿**：检查 `https://github.com/mrgolftech/englishbooks/actions` 中 `verify` → `docker` → `release` 全部通过。
4. **在生产节点 `yt` 一键滚动升级**：
   ```bash
   cd /root/englishbooks
   # 将 docker-compose.yml 中的镜像标签更新为目标版本（如 v0.2）
   sed -i 's|englishbooks:v[0-9.]*|englishbooks:v0.2|' docker-compose.yml
   docker compose pull && docker compose up -d
   docker ps --filter name=englishbooks
   curl -fsS https://<你的域名>/api/health
   ```

### 场景 B：更新静态媒体文件（封面、音频等）
1. 仅增量同步变更的媒体文件到 `yt:/root/englishbooks/media/` 对应路径。
2. 由于媒体路由下发了 `Cache-Control: public, max-age=31536000, immutable`，**必须同步递增 `web/src/api/client.js` 中的 `MEDIA_CACHE_VERSION`**，再按场景 A 推送新版本并升级容器，所有已缓存终端即可自动刷新。

### 场景 C：更新绘本内容/时间轴数据库
- **严禁直接用本地 `englishbooks.db` 覆盖线上数据库**，否则会丢失线上真实用户的账号、阅读进度、收藏与生词本。
- 正确做法：先在 `yt` 做在线热备，再通过增量 SQL 脚本仅更新内容表（`series` / `books` / `book_pages` / `book_anim_captions` / `dict_entries` / `dict_context_patches`），保持用户业务表（`users` / `devices` / `reading_progress` / `favorites` / `vocab_*`）原封不动。

### 场景 D：Android Release 签名 APK 构建与 Web 热更新
- **纯前端/Web 更新（推荐）**：按场景 A 升级 Docker 服务后，服务端会自动生成新的 `/app-shell-manifest.json` 清单；手机端已安装的「趣听绘本」App 重启后通过 `WebAssetCache` 自动拉取最新静态资源，**无需重新安装 APK**。
- **原生壳变更（`android/` 目录）**：推送 `app-vX.Y.Z` 标签触发 `.github/workflows/build-android-apk.yml`，CI 自动读取 GitHub Actions 加密 Secrets 中的持久化 Release Keystore 完成正式签名构建与 Release 发布；新旧 Release 包证书一致，手机直接覆盖安装且**免重新登录**。

---

## 4. 备份、回滚与运维注意事项

- **SQLite 定时在线热备（在 `yt` 上执行）**：
  ```bash
  mkdir -p /root/englishbooks/backups
  python3 -c "import sqlite3,datetime; ts=datetime.datetime.now().strftime('%Y%m%d-%H%M'); s=sqlite3.connect('/root/englishbooks/data/englishbooks.db'); d=sqlite3.connect(f'/root/englishbooks/backups/eb-{ts}.db'); s.backup(d); d.close(); s.close()"
  ```
- **一键回滚**：若新版本异常，把 `yt:/root/englishbooks/docker-compose.yml` 改回上一稳定标签（如 `ghcr.io/mrgolftech/englishbooks:v0.1`），执行 `docker compose up -d` 即可在 3 秒内回滚。
- **卷挂载约束**：必须挂载整个 `./data:/app/data` 目录，绝不能单文件挂载 `englishbooks.db`，否则 SQLite WAL 文件（`-wal` / `-shm`）无法正常落盘。
- **公网安全基线**：首次上线后立即登录管理员后台修改默认密码并清理测试账号；后续若迁移至 CDN/对象存储（如 Cloudflare R2），只需构建时传入 `VITE_MEDIA_BASE_URL` 并在 `server/src/middleware/security.ts` 的 CSP `img-src` / `media-src` 中放行对应域名即可。
