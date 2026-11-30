# Scrcpy-GUI 1.1.0

Windows 上的 scrcpy 桌面客户端。主进程直接实现 scrcpy-server 5.x 协议，渲染进程用 WebCodecs 解码视频，设备画面、操作栏和独立窗口都由 React 管理。

作者：NIL · [NILNILL/Scrcpy-GUI](https://github.com/NILNILL/Scrcpy-GUI)

![控制台](screenshots/30-home-character.png)

## 下载

- [Scrcpy-GUI 1.1.0 安装包](https://github.com/NILNILL/Scrcpy-GUI/releases/download/1.1.0/Scrcpy-GUI-1.1.0-setup.exe)
- [键盘按键悬浮球插件 1.0.0](https://github.com/NILNILL/Scrcpy-GUI/releases/download/1.1.0/plugin-tap-keyboard-1.0.0.zip)
- [全部 Releases](https://github.com/NILNILL/Scrcpy-GUI/releases)

安装包不内嵌插件；`win-unpacked` 的 `plugins/tap-keyboard` 是可直接删除的外部插件。安装版把插件 zip 解压到 `%APPDATA%\Scrcpy-GUI\plugins\`。

## 功能

- **多设备**：USB 与 Wi-Fi 设备可同时连接，每个设备有独立视频页和操作栏。
- **独立设备窗口**：任意设备可弹出为独立窗口，关闭后收回控制台；窗口会随手机横竖屏自动调整尺寸。
- **直接控制**：返回、主页、最近任务、音量、电源、息屏/亮屏、旋转、通知栏、快捷设置、截图、录屏、全屏、键盘接管、文本输入、断线重连。
- **横竖屏自适应**：读取 scrcpy 会话的新尺寸，重建解码器并重新计算画布；主窗口和独立窗口都不需要手动缩放。
- **主题**：跟随系统 / 浅色 / 深色；五种强调色。
- **三语言**：简体中文、繁体中文、English；切换语言需重启。
- **设置持久化**：主题、语言、视频参数、连接参数、路径、窗口位置、CLI 历史保存在 `%APPDATA%\Scrcpy-GUI\settings.json`。
- **内置命令行**：设置 → 命令行，支持 `scrcpy` / `adb` 命令、提示、补全、历史和实时输出。
- **外部插件宿主**：插件是独立文件夹，运行时注入渲染进程；不写入 `app.asar`。没有插件时软件正常运行，插件页不显示启用/关闭开关。
- **键盘按键悬浮球插件 1.0.0**：物理键映射到屏幕坐标，短按点击、按住长按；支持聚焦、多点触控、长久编辑、大小/不透明度调整、横竖屏独立布局和方案 JSON 导入/导出。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 桌面外壳 | Electron 45（Windows x64） |
| UI | React 19 + TypeScript + 手写 CSS 设计系统 |
| 构建 | electron-vite 6 / Vite 8 |
| 视频 | scrcpy-server 5.0.1 H.264/H.265 流 → WebCodecs `VideoDecoder` → Canvas 2D |
| 控制 | 主进程直接实现 scrcpy control 协议：touch / key / scroll / rotate / panel / clipboard |
| 设备 | adb（随 scrcpy 分发） |
| 打包 | electron-builder / NSIS |
| 插件 | 外部 `plugin.json` + JS 入口，渲染进程动态加载 |

项目没有原生 Node 模块，视频解码使用 Chromium 自带的 WebCodecs。

## 实现结构

```text
src/
  main/
    index.ts           窗口、IPC、设备轮询、会话与独立窗口管理
    adb.ts             adb 封装：devices / push / forward / shell / screencap
    scrcpy-session.ts  scrcpy-server 启动、socket 握手、视频分包、控制消息序列化
    cli.ts             命令行执行器
    settings.ts        设置深合并、校验与持久化
    paths.ts           内置/外置 scrcpy 路径解析
  preload/             contextBridge 暴露的 window.api
  renderer/
    components/        Home / Stage / DevicePane / ControlBar / VideoCanvas / Settings / CLI
    plugins/           插件宿主、挂载点、类型
    state/store.tsx     全局状态、会话订阅、主题、全屏
    i18n/              en / zh-CN / zh-TW
    styles.css         设计系统与全部界面样式
  shared/              主进程与渲染进程共享类型、默认值
```

### 视频链路

1. 主进程把 `scrcpy-server.jar` push 到 `/data/local/tmp/scrcpy-server.jar`。
2. 建立 `adb forward`，用 `app_process` 启动 server。
3. 读取 64 字节设备元数据、4 字节 codec id、12 字节会话头。
4. 解析 12 字节视频包头，把 H.264/H.265 数据通过 IPC 送给渲染进程。
5. `VideoDecoder` 解码，Canvas 2D 绘制；解码队列过长时丢弃非关键帧。

### 控制链路

- 控制消息直接按 scrcpy control 协议序列化到 socket。
- 触屏消息包含归一化坐标换算后的像素坐标、屏幕宽高、`pointerId`、压力、按钮状态。
- 多点触控使用不同 `pointerId` 同时下发 down，分别 up。
- 键盘、滚动、旋转、通知栏、剪贴板等使用同一控制 socket。

### 旋转与尺寸变化

- scrcpy 会话头携带新的视频宽高。
- `VideoCanvas` 在尺寸变化时重建解码器，重新读取 SPS/PPS 和关键帧。
- 画布按当前帧宽高比显式 fit，而不是只依赖 CSS `object-fit`；因此旋转后不需要缩放窗口。
- 独立窗口通过 IPC 根据视频宽高比重新计算窗口尺寸并居中。

### 设备身份

- 优先使用 `ro.serialno`，失败时回退 `settings get secure android_id` / adb serial。
- 插件用该稳定 key 记忆手机方案，因此 USB 与 Wi-Fi 切换后仍能匹配同一台手机。

## 插件机制

插件目录：

```text
plugins/tap-keyboard/
  plugin.json
  index.js
  README.md
```

- 应用扫描 exe 同级 `plugins/` 和 `%APPDATA%\Scrcpy-GUI\plugins\`。
- `plugin.json` 声明 `id`、`name`、`version`、`entry`、`apiVersion`、`revision`。
- 插件入口在渲染进程通过 `new Function` 注入，注册设备悬浮层和设置页。
- 应用只提供宿主 API：发送触屏事件、读写插件数据、文件导入/导出、通知、聚焦窗口。
- 插件不进入 `app.asar`。删除插件文件夹后不会残留内嵌代码，插件页不再显示开关。
- 插件代码拥有渲染进程权限，只能安装可信来源；这是有意的本地插件模型，不是沙箱。

## 开发

环境：

- Windows 10/11 x64
- Node.js ≥ 20
- pnpm ≥ 9
- scrcpy 5.0.1 Windows x64（仓库不包含二进制文件）

```bash
pnpm install
pnpm dev
```

构建：

```bash
pnpm build
pnpm exec electron-builder --win --x64
```

产物：

```text
release/Scrcpy-GUI-1.1.0-setup.exe
release/win-unpacked/
```

## 程序员会问的问题

### 为什么不用 `scrcpy.exe` 的窗口嵌入？

原版 scrcpy 使用 SDL 窗口，嵌入 Electron 会遇到 Chromium 合成、子窗口层级、输入焦点和缩放冲突。这里直接实现 scrcpy 协议，视频就是普通 Canvas，因此能自然参与 React 布局，也方便做多设备、独立窗口和全屏。

### 为什么不用 Node 原生模块或 FFmpeg？

视频解码交给 Chromium 的 WebCodecs，避免分发和编译原生模块；安装包不依赖额外运行库。代价是只支持 Chromium 支持的 codec，且需要 Electron 的 WebCodecs 实现。

### 延迟和性能如何控制？

- 解码在主进程之外，渲染进程用 `VideoDecoder` 异步解码。
- 解码队列超过阈值时丢弃非关键帧，避免延迟累积。
- 控制消息不经过 React 状态，直接通过 IPC 发送到主进程 socket。
- 插件触摸只在电脑端处理，不向手机安装任何服务。

### 多设备如何隔离？

每个设备对应主进程中的一个 `ScrcpySession`。会话更新通过统一广播发给所有窗口，渲染进程用 session id 区分；视频 chunk 包含 session id，解码器按 id 过滤。独立窗口通过 `?detached=<sessionId>` 路由到单个设备。

### 横竖屏切换为什么需要重建解码器？

旋转后编码尺寸和 SPS/PPS 会变化，旧的 `VideoDecoder` 配置不再匹配。代码监听会话尺寸变化，关闭旧解码器，等待新的 config + key frame 后重建；画布同时重新 fit。

### 多点触控的 pointerId 如何分配？

插件为每个按下的映射键分配唯一正整数 pointerId，与 down/up 成对发送。不同按键同时按下时使用不同 id，Android 侧因此能识别多个触点。

### 插件为什么不直接编进应用？

插件是可选能力，且需要满足“删除即彻底移除”的要求。应用只提供宿主和注入点，插件文件独立存在；没有插件时插件页只显示空状态。代价是插件拥有渲染进程权限，必须只安装可信来源。

### 设备 USB / Wi-Fi 切换后为什么还能记住方案？

不使用 adb 的临时 transport serial 作为唯一标识，而是读取设备稳定的 `ro.serialno`；失败时回退 Android ID 或 adb serial。插件按稳定 key 保存方案，因此同一手机换连接方式仍能命中。

### 为什么安装包没有签名？

当前构建使用 electron-builder 的未签名配置，Windows 可能显示 SmartScreen 提示。正式分发需要配置 Authenticode 证书。

### 支持音频吗？

当前版本只镜像视频（`audio=false`），不转发音频。scrcpy 5.x 的音频链路可以在此基础上扩展。

## 已知限制

- Windows x64。
- 仅支持 scrcpy 5.x 的流格式；协议变更需要适配。
- 不转发音频。
- 安装包未签名。
- 插件模型是本地可信代码注入，不提供沙箱隔离。

## 版本目录

- [`v1.0.0/`](v1.0.0/)：旧版源码，不包含插件。
- [`v1.1.0/`](v1.1.0/)：当前源码。
- [`plugin-tap-keyboard/`](plugin-tap-keyboard/)：键盘按键悬浮球插件 1.0.0。

## 许可

- Scrcpy-GUI：MIT License，见 [LICENSE](LICENSE)。
- scrcpy：Apache-2.0，见 scrcpy 项目。
