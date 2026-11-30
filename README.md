# Scrcpy-GUI 1.1.0

> 把手机，放进桌面。

Scrcpy-GUI 是面向 Windows 的 scrcpy 桌面客户端。它把 scrcpy 的镜像能力放进一个圆润、柔和、可切换主题的图形界面中：连接手机后进入控制台，每个设备拥有独立的操作栏，也可以把任意设备弹出为单独的窗口操控。

作者：**NIL** · GitHub：[NILNILL/Scrcpy-GUI](https://github.com/NILNILL/Scrcpy-GUI)

![设备中心](screenshots/30-home-character.png)

## 功能

- **多设备同屏**：USB 与 Wi-Fi 设备可同时连接，每个设备拥有独立视频画面和操作栏。
- **独立设备窗口**：把设备弹出为独立窗口，窗口内保留完整的视频和操作栏；关闭窗口即可收回控制台。设置中可开启“连接后自动弹出独立窗口”。
- **插件系统（插件 1.0.0）**：插件是独立文件夹，不嵌入应用。`win-unpacked` 的 `plugins` 目录附带当前插件，删除后软件正常运行；安装版把插件文件夹复制到用户插件目录即可。插件页只有在检测到插件时才显示启用/关闭开关。
- **横竖屏自适应**：手机旋转后视频会自动重新布局并充分利用窗口宽度，不需要手动缩放窗口。
- **主控栏**：设备标签、USB/Wi-Fi、实时 FPS、网格/专注视图、添加设备、全部断开。
- **直接控制**：返回、主页、最近任务、音量 ±、电源、息屏/亮屏、旋转、通知栏、快捷设置、收起面板、截图、录屏、全屏、键盘接管、发送文本、重新连接。
- **主题**：跟随系统 / 浅色 / 深色；五种主题色：大肥鱼蓝、Claude 橙、樱花粉、薄荷绿、薰衣草紫。
- **三语言**：简体中文、繁体中文、English，可跟随系统。切换语言需要重启，取消不会写入设置。
- **设置记忆**：主题、语言、镜像参数、路径、窗口位置和命令行历史保存在 `%APPDATA%\Scrcpy-GUI\settings.json`。
- **内置命令行**：设置 → 命令行，支持 `scrcpy` / `adb`、输入提示与补全、历史、快捷命令、实时输出。
- **本地运行**：视频在电脑端通过 WebCodecs 解码，不需要账号或云服务。

![独立窗口设置](screenshots/95-settings-connection.png)

## 版本目录

- [v1.0.0](<v1.0.0/>)：旧版源码，不包含插件。
- [v1.1.0](<v1.1.0/>)：当前源码，插件通过外部文件夹注入。
- [plugin-tap-keyboard](<plugin-tap-keyboard/>)：键盘按键悬浮球插件 1.0.0。

## 插件系统

![按键悬浮球](screenshots/162-portrait-after-landscape.png)

![独立设备窗口横屏自适应](screenshots/170-detached-landscape.png)

从 1.1.0 开始，插件作为独立文件夹存在。`release/win-unpacked/plugins/tap-keyboard` 附带当前插件，可直接运行；安装版把 `plugin-tap-keyboard` 文件夹复制到：

```text
%APPDATA%\Scrcpy-GUI\plugins\
```

然后打开 **设置 → 插件 → 重新扫描**。插件文件夹被删除后，软件正常运行，插件页不再显示开启/关闭开关。

- 插件不会被打进 `app.asar`；它只是外部文件夹，通过注入方式加载，删除文件夹即可彻底移除。
- 插件目录中的每个文件夹包含 `plugin.json` 和入口 JS。
- 插件版本：**1.0.0**（revision 3）。
- 插件只在本机渲染进程执行，通过宿主提供的 API 访问设备控制通道；请只安装可信来源的插件。
- 插件数据独立保存在 `settings.json` 的 `plugins.data` 中；删除插件文件夹后数据保留，重新安装可继续使用。

## 键盘按键悬浮球

独立的 `plugin-tap-keyboard` 插件把控制端键盘按键映射到手机屏幕位置：

- **键盘聚焦**：点击「聚焦键盘」或设备画面后，物理键盘事件只发送到当前聚焦的设备；多设备时不会串到其他设备。
- **多点触控**：同时按住多个已映射的物理按键时，会使用不同的 pointerId 同时按下多个屏幕触点，分别松开、分别抬起。
- **长久编辑模式**：点击「编辑全部」或快速添加后进入持续编辑状态，可以继续添加按键、拖动、调整大小和不透明度；只有点击「保存」才写入，取消则全部还原。
- **快速添加**：点击「快速添加」后按下电脑键盘上的按键（例如 W），这个键会绑定到新增悬浮球的当前位置。
- **拖动位置**：新增的悬浮球会进入编辑状态，用鼠标拖到手机画面上的目标位置。
- **大小和不透明度**：编辑时在悬浮球右侧出现小面板；也可以拖动悬浮球右侧的小圆点直接缩放。面板可调大小和不透明度。
- **点击/长按**：点击悬浮球会在该位置模拟触屏按下/抬起；长按保持按下，松开抬起。
- **实体键盘**：开启「实体键盘映射」后，按下已映射的物理键盘按键会在对应位置模拟触屏点击或长按（输入框和弹窗中不会触发）。
- **导入/导出**：当前方案可导出为独立 JSON 文件，包含竖屏/横屏布局、归一化坐标、大小和不透明度；在其它设备导入即可复用，不依赖分辨率。
- **横竖屏布局**：插件根据视频方向自动切换竖屏/横屏按键布局；旋转手机后主窗口和独立设备窗口都会自动调整大小与画布，不需要手动缩放。
- **方案与记忆**：支持多套按键方案，并按稳定设备标识记忆手机；同一台手机即使 USB / Wi-Fi 变化也会自动加载之前的方案。
- 所有悬浮球和触摸逻辑都在电脑端，不占用手机额外性能。

插件目录结构：

```text
plugin-tap-keyboard/
  plugin.json
  index.js
  README.md
```


## 技术栈

| 层 | 技术 |
| --- | --- |
| 桌面壳 | Electron 45 |
| 界面 | React 19、TypeScript、手写 CSS |
| 构建 | electron-vite 6、Vite 8 |
| 视频 | scrcpy-server 5.0.1、WebCodecs `VideoDecoder`、Canvas 2D |
| 控制 | 直接实现 scrcpy control 协议 |
| 设备 | adb（随 scrcpy 分发） |
| 插件 | 独立文件夹 + `plugin.json` + 渲染进程注入 |
| 打包 | electron-builder、NSIS |

项目没有引入原生 Node 插件：视频解码由 Chromium 的 WebCodecs 完成。

## 开发环境

- Windows 10/11 x64
- Node.js ≥ 20
- pnpm ≥ 9
- 一部开启 USB 调试的 Android 设备

## 准备 scrcpy

仓库不包含 scrcpy 二进制文件。请从官方发布页下载 **scrcpy 5.0.1 Windows x64**：

<https://github.com/Genymobile/scrcpy/releases>

解压后把文件夹放到仓库根目录，并保持名称为：

```text
scrcpy-win64-v5.0.1/
  adb.exe
  scrcpy.exe
  scrcpy-server
  ...
```

应用会优先读取以下位置，因此也支持把新版 scrcpy 放在 `Scrcpy-GUI.exe` 同级目录来升级：

1. 设置中自定义的 scrcpy 文件夹
2. 可执行文件同级的 `scrcpy/`
3. 安装目录的 `resources/scrcpy/`
4. 开发目录的 `scrcpy-win64-v5.0.1/`

## 运行与构建

```bash
pnpm install
pnpm dev          # 开发模式
pnpm build        # 构建 out/
pnpm typecheck    # 类型检查
pnpm dist         # 生成 NSIS 安装包
```

`pnpm dist` 需要仓库根目录存在 `scrcpy-win64-v5.0.1/`。构建产物在 `release/`：

- `Scrcpy-GUI-1.1.0-setup.exe`
- `win-unpacked/`

## 使用

1. 在手机开发者选项中打开 USB 调试，连接电脑并允许调试授权。
2. 打开 Scrcpy-GUI，在设备中心点击“开始投屏”。
3. 在控制台使用设备操作栏；点击画面右上角的弹出按钮可打开独立窗口。
4. 独立窗口关闭后设备会回到控制台，不会断开连接。
5. 设置 → 连接 → 开启“连接后自动弹出独立窗口”，之后每次连接都会默认弹窗。

键盘接管开启后，点击画面即可输入，按 `Esc` 退出。右键返回，滚轮滚动。

## 命令行

设置 → 命令行提供 `scrcpy` 与 `adb` 命令的二级页面，支持输入提示、`Tab` 补全、历史记录和实时输出。常用命令可以通过快捷按钮填入。

## 关于

Scrcpy-GUI 为日常使用 scrcpy 提供一个更完整、更易用的桌面界面。它保留 scrcpy 的低延迟和本地解码，同时补齐多设备管理、独立窗口、主题、语言、命令行和设置记忆。

项目使用 Electron + React + WebCodecs，视频协议直接与 scrcpy-server 通信，因此手机画面可以和界面自然融合，不需要嵌入外部播放器窗口。

## 兼容性

默认支持 **scrcpy 5.0.1**，启动时会读取 `scrcpy.exe --version` 作为 server 版本参数。协议层使用 5.x 的流格式；如果未来 scrcpy 出现破坏性变更，可以继续使用设置页的命令行启动原版 `scrcpy.exe`，或换用兼容版本。

## 已知限制

- 当前版本只镜像视频，不转发音频。
- 视频解码依赖 Chromium 的 WebCodecs 与系统硬件解码能力。
- 录屏为 Canvas 捕获的 WebM，不包含设备原始音频。
- 安装包未代码签名，Windows 可能显示“未知发布者”。

## 开发者

**NIL** · [NILNILL](https://github.com/NILNILL)  
项目主页：[NILNILL/Scrcpy-GUI](https://github.com/NILNILL/Scrcpy-GUI)

## 开源协议

- **Scrcpy-GUI：MIT License**，详见 [LICENSE](LICENSE)。
- **scrcpy / scrcpy-server：Apache-2.0**，版权归 Genymobile 所有。
- 图标原画：由项目作者提供，仅做适配裁切与组合。

选择 MIT 是因为它足够宽松，允许个人和商业使用、修改与再分发，同时保留版权和免责声明；与独立进程调用的 Apache-2.0 scrcpy 兼容。

---

Copyright © 2026 NIL
