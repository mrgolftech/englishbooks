# 手机端与 Pad 端套壳技术选型与原生防露馅规范

> 规划日期：2026-12-25。本文确立 **趣听绘本（LittleRead / EnglishBooks）** 手机端与 Pad 端横版 App 的技术选型、原生套壳架构、防露馅打磨清单、离线缓存与断网容灾铁律，完整继承并针对**默认横屏儿童学习场景**升级同工作区 `english` 项目（EchoClip `app-v0.6.0 ~ v0.9.6`）经真机充分验证的实战经验。

---

## 1. 核心技术选型结论

### 1.1 采用方案：极简原生 Kotlin WebView 壳（横屏锁定版）

| 候选方案 | 包体 | 原生锁横屏 | 脱角标 / 去 GMS | 防露馅与离线控制力 | 结论 |
|---|---|---|---|---|---|
| **极简原生 Kotlin WebView 壳（采用）** | ~0.7–0.9 MB | **100% 原生强制横屏**（`sensorLandscape`） | **100% 独立无角标** | 最高（状态栏/挖孔/长按/弹窗/返回键/录音/离线回环媒体） | **首选落地** |
| 纯 PWA（Edge / Chrome 钉选） | 0 MB | Android 仅 PWA 生效，iOS 无法锁屏 | Edge 与无 GMS 国产机强加浏览器角标 | 弱（无 CORS 离线视频能力、冷启动 SW 竞态） | 仅作浏览器/iPad 兼容入口 |
| TWA（Bubblewrap） | ~1–2 MB | 依赖宿主浏览器 | 强依赖 Chrome + `assetlinks.json` | 弱（校验异常退化出地址栏） | 不适用私有部署 |
| Capacitor / Flutter / Tauri | 4–40 MB | 支持 | 无角标 | 高，但依赖链重、CI 慢、改原生逻辑受限 | 对远程加载型应用过度设计 |

**核心工程收益**：
1. **业务热更新免重装**：前端与后端继续部署在 `yt`（`huiben.1616516.xyz`），日常页面/课程/UI 迭代直接服务端滚动升级，打开 App 即生效；仅调整原生权限、启动屏、图标或壳能力时才重发 APK。
2. **原生系统级锁横屏**：通过 `AndroidManifest.xml` 声明 `android:screenOrientation="sensorLandscape"`，手机与 Android Pad 点开图标即直接进入左右自适应横屏，彻底解决 Web/PWA 无法锁横屏的痛点。
3. **零本地 Android SDK**：沿用 EchoClip 的 GitHub Actions 云端构建方案（`ubuntu-latest` + JDK 17 + Gradle 8.9 + AGP 8.7.2 + Kotlin 2.0.21 + R8 压缩），仓库不提交 `gradle-wrapper.jar`，私有域名通过 Secrets/Inputs 注入并脱敏。

### 1.2 多端形态与方向策略

| 终端形态 | 默认 UI 形态 | 横屏策略与说明 |
|---|---|---|
| **Android 手机 / Pad（原生套壳 APK）** | **自动启用横版儿童 App UI** | `AndroidManifest.xml` 强制 `sensorLandscape`（支持左右翻转）；UA 追加 `LittleReadAndroid/<ver>` 并注入 `window.LittleReadNative`，前端自动命中 `html.is-native-app` 与横版儿童皮肤。 |
| **iPad / Android 平板浏览器 & PWA** | **横握自动启用横版儿童 UI** | `manifest.webmanifest` 设 `orientation: "landscape"`；平板横屏天然适配，竖握保留可用布局或给出轻引导。 |
| **iPhone Safari / 手机普通浏览器** | 横握自动启用横版儿童 UI；竖握保留竖版兜底 | 因 iOS WebKit 系统禁止 `orientation.lock()`，**禁止默认用 CSS `rotate(90deg)` 强行旋横**（会导致输入法方向错乱、滑动轴向发涩、`<video>` 全屏回跳竖屏）。竖屏提供温和引导条「横握手机体验儿童横版模式」。 |
| **桌面端（PC 浏览器）** | 保持现有高效家长/管理标准版 | 默认维持侧边栏大屏布局；设置页可提供一个「体验儿童横版界面」手动切换开关，方便开发调试与大屏投屏。 |

---

## 2. 继承自 EchoClip 的原生防露馅铁律（全量落地要求）

本项目套壳包名建议 `xyz.littleread.app`，JS Bridge 统一命名为 **`window.LittleReadNative`**（前端封装于 `web/src/lib/native.js`）。以下 10 项防露馅能力为 **P0 必选项**，缺一不可：

### 2.1 禁用长按选字与拖图（精确放行输入框）
- **前端全局样式**：在 `html.is-native-app` 与 `@media (pointer: coarse)` 下禁用 `user-select`、`-webkit-touch-callout`、`-webkit-user-drag` 与 `overscroll-behavior: none`；**精确放行** `input`、`textarea`、`[contenteditable="true"]` 允许长按粘贴与选字；保留桌面端正常划词复制。
- **原生层**：`wv.setOnLongClickListener { wv.hitTestResult.type != WebView.HitTestResult.EDIT_TEXT_TYPE }` 拦截非输入框长按菜单；设 `overScrollMode = View.OVER_SCROLL_NEVER`、`setSupportZoom(false)`、`isHapticFeedbackEnabled = false`。
- **业务验证**：绘本点读热区、点词查义、背单词气泡均走 React 独立点击事件，不依赖 `window.getSelection()`。

### 2.2 横屏安全区、挖孔屏（Cutout）与 Android 15 Edge-to-Edge
- **强制适配 Android 7 ~ Android 15+（`minSdk 24 / targetSdk 35`）**：
  - 统一调用 `WindowCompat.setDecorFitsSystemWindows(window, false)`；
  - `rootContainer` 绑定 `ViewCompat.setOnApplyWindowInsetsListener`，消费 `Type.systemBars() or Type.displayCutout() or Type.ime()`：
    - **横屏挖孔屏关键点**：手机横握时前置摄像头挖孔位于屏幕**左侧或右侧**，必须同时正确消费 `left` / `right` 的 `displayCutout` insets（不能只消费 `top` / `bottom`），并将 `android:windowLayoutInDisplayCutoutMode` 设为 `shortEdges`，避免左侧返回栏或右侧悬浮按钮被挖孔遮挡；
    - 纳入 `Type.ime()` 确保搜索弹窗与登录输入框弹起软键盘时不被遮挡；
    - 沉浸式全屏点读/视频态下按需隐藏系统状态栏（`BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`），退出时通过 `ViewCompat.requestApplyInsets` 恢复。
  - **日夜主题双向同步**：前端切主题时调用 `LittleReadNative.setThemeMode(mode, isDark)`（传递完整 `light | dark | system` 语义，不仅传布尔值），原生同步更新 `rootContainer` 背景色、`isAppearanceLightStatusBars / isAppearanceLightNavigationBars` 及 Android 10+ `isNavigationBarContrastEnforced = false`。

### 2.3 四层无缝沉浸式品牌启动屏（横屏版 · 零黑屏零反色闪）
严格沿用 EchoClip `app-v0.9.0` 的四层接力架构：
1. **L1 · OS 进程前启动屏**：独立横屏矢量徽标 `ic_splash_logo.xml`（**禁止直接复用桌面图标**），Android 12+ 通过 `UiModeManager.setApplicationNightMode()` 持久化应用级深浅色模式，确保进程创建前底色与 App 内设置零闪烁一致；Android 11 及以下在 `LittleReadApp.onCreate()` 调 `AppCompatDelegate.setDefaultNightMode()`。
2. **L2 · 原生横屏品牌动画舞台（`SplashOverlayView`）**：`installSplashScreen()` 立即移交同色全屏动画层（暖奶黄 `#FFF6CC` 浅色 / 深暖炭 `#16161A` 深色），呈现「趣听绘本 · LittleRead」横版居中品牌徽标、副标语与柔和音频波形动画。
3. **L3 · Web 同色内联引导屏（`.lr-boot`）**：`web/index.html` `<head>` 同步内联脚本在首绘前同步主题类并回调 `setThemeMode(mode, isDark)`，`#root` 内置与原生 100% 同色同徽标的骨架。
4. **L4 · React 双帧精确撤屏**：`App` 挂载后经双层 `requestAnimationFrame` 调用 `LittleReadNative.onAppReady()`；保留 **`520ms` 最短停留防闪现**、`320ms` 轻放大淡出退场、**`750ms` 慢网安抚提示**与 **`2800ms` 硬超时兜底**，退场与 `onDetachedFromWindow` 必清理所有 `ValueAnimator` 与 `Runnable`。
- **桌面图标规范**：Android 8.0+ 使用 `mipmap-anydpi-v26` Adaptive Icon（`108dp` 矢量画布，主体严格居中于 `66dp` 安全圆内，满幅底色无圆角）+ `mipmap-xxxhdpi` 兼容 Android 7.x；Web PWA 严格拆分 `purpose: "any"` 与 `purpose: "maskable"`。

### 2.4 消除 `<video>` 灰底黑圆圈与触屏粘性 `:hover`
- **视频占位双层根治**：前端所有 `<video>` 必须传高清 `poster` 封面；原生层重写 `WebChromeClient.getDefaultVideoPoster()` 返回 `1×1` 透明 `Bitmap`，彻底消灭系统默认巨大灰底播放图标。
- **零触屏粘性 `:hover`**：全站所有 `:hover` 样式严格包裹在 `@media (hover: hover) and (pointer: fine)` 中，仅桌面鼠标生效，杜绝手机/Pad 点击后残留底色高亮。

### 2.5 四级原生返回键、外链隔离与壳内去 PWA 提示
- **四级 `OnBackPressedCallback`**：① 全屏视频中先退出全屏 → ② 调用 `window.__littlereadHandleBack()` 优先关闭前端弹窗/设置面板/字幕抽屉/查词卡 → ③ `webView.canGoBack()` 返回上一页 → ④ 首页 2 秒内双击返回退出并 Toast 提示。
- **外链隔离**：`shouldOverrideUrlLoading` 仅壳内打开同源 `allowedHost`，外部 `http/https` 交由 `Intent.ACTION_VIEW` 拉起系统浏览器。
- **壳内去 PWA 提示**：检测到 `LittleReadNative` / `LittleReadAndroid` UA 时自动隐藏「安装到桌面（PWA）」按钮。

### 2.6 严禁弹窗暴露网站域名（原生接管 JS 对话框）
- 在 `WebChromeClient` 统一覆写 `onJsAlert`、`onJsConfirm`、`onJsPrompt`，使用原生 `AlertDialog.Builder` 渲染，标题固定为 `R.string.app_name`（`趣听绘本`），**严禁任何弹窗或提示中暴露私有域名/URL**；
- 必须处理 `if (isFinishing || isDestroyed) { result.cancel(); return true }` 并绑定 `.setOnCancelListener { result.cancel() }`，防止取消弹窗时 `JsResult` 未回调导致 WebView JS 线程永久挂死。

### 2.7 录音跟读权限、自动播音与原生 TTS 兜底
- **麦克风录音闭环（支持绘本逐句录音回放与伴奏配音）**：
  1. `AndroidManifest.xml` 声明 `RECORD_AUDIO`、`MODIFY_AUDIO_SETTINGS` 及 `android.hardware.microphone`（`required="false"`）；
  2. 重写 `WebChromeClient.onPermissionRequest`，**仅放行 `RESOURCE_AUDIO_CAPTURE`**，拒绝其余敏感权限；
  3. 经 `ActivityResultContracts.RequestPermission()` 拉起系统运行时授权后再 `request.grant(...)`；
  4. 开启 `domStorageEnabled = true`、`databaseEnabled = true`、`CookieManager.setAcceptCookie(true)` 保证登录态与 IndexedDB 录音持久化。
- **自动播音与原生 TTS**：设置 `mediaPlaybackRequiresUserGesture = false`（防止点读翻页、背单词切题、快乐听连播被拦截）；在 `NativeBridge` 暴露原生 `TextToSpeech`（`LittleReadNative.speak(text, rate)`）作为国产机型无 `window.speechSynthesis` 时的兜底发音。
- **R8 混淆红线**：Release 开启 `isMinifyEnabled = true` 时，`proguard-rules.pro` 必须保留全部 `@JavascriptInterface` 方法，严禁裁掉 JS Bridge。

---

## 3. 离线缓存、本地回环媒体与断网零白屏架构

### 3.1 严禁 `shouldInterceptRequest` 模拟视频 `206`（必须用本地 `127.0.0.1` 回环 HTTP）
- **Chromium 实锤缺陷（Issue `#40739128` / `#571186732`）**：Android WebView 149+ 在 `shouldInterceptRequest` 返回 `206` 时忽略 `Content-Range` 并对已 `seek` 的流二次 `skip`，必然触发 `net::ERR_FAILED`。
- **架构定论**：`shouldInterceptRequest` 仅用于返回完整 `200 OK` 静态资源；离线绘本音视频与大媒体缓存**必须**由原生 `LocalMediaServer` 提供：
  - 仅绑定 `127.0.0.1` 随机空闲端口（绝不绑 `0.0.0.0`），每次进程启动用 `SecureRandom` 生成 32 位 hex `token` 防同机扫描；
  - `network_security_config.xml` 保持公网强制 HTTPS（`<base-config cleartextTrafficPermitted="false" />`），仅对 `127.0.0.1` 放行明文；WebView 仅设 `MIXED_CONTENT_COMPATIBILITY_MODE`（绝不开 `ALWAYS_ALLOW`）；
  - 完整支持 `HEAD / GET / OPTIONS / 200 / 206 / 416` 与并发拖拽连接，吞掉客户端中断 `IOException` 不拖垮服务线程；
  - 单课离线包须将媒体文件 + 课时 JSON（字幕/点读热区/单词）+ 封面同存，且 `<video>`/`<audio>` 绑定 `onError` 自动回退在线源。

### 3.2 全站静态资源原生磁盘缓存（`WebAssetCache`）
- 构建期由 `web/vite.config.js` 产出 `/app-shell-manifest.json`（服务端设 `Cache-Control: no-cache`）；
- 原生 `WebAssetCache`（存 `filesDir/web_cache/`）在 `MainActivity.onCreate()` 立即启动 **6 线程并发预热**全站所有懒加载 chunk：
  - **SPA HTML**：带 `If-None-Match` 短超时校验（`304` 零正文直出；写盘前须校验 `<!doctype html` / `<html` 特征防公共 Wi-Fi Portal 污染缓存），断网 `<1ms` 返回本地缓存，仅从未联网时回退 `file:///android_asset/offline.html`（`onReceivedError` 严格仅拦 `request.isForMainFrame`）；
  - **内容哈希资产（`/assets/*`）与公共图标**：纯 Cache-First 0ms 磁盘直出，随新 manifest 自动清理废弃旧 hash；
  - **严禁拦截路径**：`/api/*`、`/media/*`、`/sw.js` 放行不入 `web_cache/`；壳内新版检测到 `webAssetCache: true` 时自动卸载历史 SW 消除双缓存冲突。

### 3.3 断网判定（含 VPN 虚拟网卡避坑）与零白屏闭环
1. **绝不信任 `navigator.onLine` 与 `NET_CAPABILITY_VALIDATED`**：飞行模式下 WebView `navigator.onLine` 常误报 `true`；国内环境 `VALIDATED` 因 Google 204 不可达常误杀正常网络。
2. **原生 `isOnline()` 唯一真源**：当 `activeNetwork` 含 `TRANSPORT_VPN`（Clash / Mihomo 等常驻代理）时，同步检查 `cm.allNetworks` 是否存在至少一个带 `NET_CAPABILITY_INTERNET` 的底层物理网卡（`WIFI / CELLULAR / ETHERNET`），无物理网卡 `<1ms` 直接判定离线。
3. **前端三道防线**：
   - API 层 `AbortController` 超时 + 20 秒离线熔断（点「重试」或 `window.online` 立即清零）；
   - **Local-First 首帧同步水合**：首页与点读页首帧优先读本地缓存，消除切页骨架屏闪烁；
   - **核心弹窗禁独立懒加载**：点读器设置弹窗、字幕抽屉、查词卡直接静态合入播放页，杜绝断网动态 `import()` 静默失效；
   - **全局路由 `ErrorBoundary` 保活导航**：任何子页异常绝不整页白屏死锁。

---

## 4. 云端 CI 构建、签名与发布约束

- **工作流位置（后续创建）**：`.github/workflows/android-apk.yml`（触发：`workflow_dispatch` + `push` tags `app-v*`）。
- **脱敏铁律**：仓库禁止硬编码 `huiben.1616516.xyz` 或任何密钥，构建期通过 `-PappUrl` / `LITTLEREAD_APP_URL` 注入并用 `::add-mask::` 脱敏；`.dockerignore` 排除 `android/` 与 `appui/` 不拖慢服务端镜像构建。
- **固定签名**：一次性生成独立 `.jks` 并存入 GitHub Secrets（`ANDROID_KEYSTORE_B64` 等 4 项），确保后续 APK 支持直接覆盖安装不丢登录态与本地缓存/录音；每次产出附带 `.sha256` 校验并自动发布 GitHub Release。
