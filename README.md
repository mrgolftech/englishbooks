# 趣听绘本 · LittleRead（EnglishBooks）

面向 **3–6 岁儿童自主学习 + 家长陪伴** 的全栈横屏英语启蒙平台与 Android 原生套壳 App，集成 **129 册启蒙课程（5,297 课时）** 与 **438 册动画精讲双音轨绘本**，覆盖磨耳朵、看动画、分级点读、自然拼读、趣味配音、词卡测验、SM-2 智能复习与受控家庭账号管理。

## 核心特性
- **「1 + 1」统一横屏产品架构**（详见 [appui/UI_DESIGN_SYSTEM_V2.md](appui/UI_DESIGN_SYSTEM_V2.md)）：
  - **统一主端（手机横屏 / Pad 4:3 / PC 宽屏）**：暖纸白 + 品牌暖橙单主题，横向学习画廊（支持触控横滑与鼠标滚轮横滑）、左侧系列分类书架、横向课时大卡、全屏搜索与单屏子页；手机竖屏浏览器自动展示轻量化横屏引导提示。
  - **独立运营后台（`/admin`）**：懒加载隔离样式，宽屏展示完整数据表格，窄横屏自适应卡片布局，提供账号管理、邀请码注册、设备上限与强踢、审计日志、课程 CDN 容灾切换与探活。
- **全场景儿童学习舞台**：
  - **全屏沉浸点读器**：同时支持 129 册启蒙教材归一化热区点读与 438 册动画精讲双音轨绘本，轻触画布显隐四角悬浮控（3.8 秒自动隐藏）、可折叠字幕提示抽屉、逐句录音对比、倍速/中译持久化。
  - **暖纸白黑胶熏听（「快乐听」）**：旋转黑胶唱片 + 金属唱针 + 同步双语歌词 + 定时关闭/顺序连播，播放时自动隐藏上下按键。
  - **趣味配音、全书选词与 2×2 练词、离线测验**：内置 4,911 词典、2,179 套离线测验题、逐句伴奏配音与 SM-2 生词间隔复习。
- **极简 Android 原生套壳（`android/`）**：
  - Kotlin 原生横屏 WebView 壳（`sensorLandscape` + 挖孔全屏 + 零闪烁启动屏 + 禁用系统密码保存弹窗 + `WebAssetCache` 静态资源热更新），GitHub Actions 云端 Release 签名构建，支持覆盖升级免重新登录。

## 目录结构
```text
englishbooks/
├── AGENTS.md                        # Agent 开发、UI 规范与发布 SOP
├── appui/
│   ├── UI_DESIGN_SYSTEM_V2.md       # 现行 UI 整体设计规范 v2.0（单主端横屏架构）
│   ├── APP_ARCHITECTURE_AND_SHELL_SPEC.md # Android 套壳架构与防露馅铁律
│   └── references/                  # 13 张横版交互视觉参考图
├── docs/
│   ├── COURSES_ARCHITECTURE_PLAN.md # 启蒙课程中心与双库融合架构设计
│   ├── API_CONTRACT.md              # API 与媒体端点契约速查
│   ├── DEPLOYMENT.md                # Docker 生产部署、无损升级与 APK 发布 SOP
│   ├── TECHNICAL_PLAN.md            # 初代系统架构设计归档（v1.1）
│   └── TESTING_AND_SECURITY.md      # 本机测试、白盒审计与安全回归指南
├── android/                         # Android 原生横屏 WebView 壳工程
├── server/                          # Express + TypeScript + better-sqlite3 单端口后端
├── web/                             # React 19 + React Router 7 + Vite 模块化前端
├── media/                           # 10,298 个本地精讲绘本成品媒体（不进 Git）
└── data/                            # englishbooks.db + courses.db（不进 Git）
```

## 快速启动

### 1. 首次初始化
```bash
cp .env.example .env          # 生产部署务必修改强随机 JWT_SECRET 与 ADMIN_PASSWORD
npm run install:all
npm run archive:media         # 归档本地动画精讲媒体至 media/
npm run import:books          # 导入 6 套 438 册绘本、词典与补丁至 data/englishbooks.db
npm run server:seed           # 幂等创建初始管理员账号
```

### 2. 开发模式（热更新）
```bash
npm run server:dev            # 后端 API（4100）
npm run web:dev               # 前端 Vite（5173，自动代理 /api 与 /media）
```

### 3. 生产单端口模式 & Docker 部署
```bash
npm run build && npm run start:prod   # 本机/局域网单端口 4100 启动
```
Docker 生产部署（通过宿主机卷挂载 `./data` 与只读 `./media`）：
```bash
docker pull ghcr.io/mrgolftech/englishbooks:v0.6.6
docker compose up -d
```

## 全量回归校验
```bash
npm run verify:all
```
依次校验：Phase 1 媒体与外键完整性 → 后端 `typecheck`/`build`/19 项集成与安全回归测试 → 前端 `oxlint`（0 warnings/0 errors）与 `vite build`。
