import type { InstalledPlugin, PluginCode } from './plugins'

export const APP_VERSION = '1.1.0'
export const SCRCPY_TARGET_VERSION = '5.0.1'
export const APP_AUTHOR = 'NIL'
export const APP_HOMEPAGE = 'https://github.com/NILNILL/Scrcpy-GUI'

export const ACCENT_IDS = ['ocean', 'claude', 'sakura', 'mint', 'lavender'] as const
export type AccentId = (typeof ACCENT_IDS)[number]

export const THEME_MODES = ['system', 'light', 'dark'] as const
export type ThemeMode = (typeof THEME_MODES)[number]

export const LANGUAGE_VALUES = ['system', 'zh-CN', 'zh-TW', 'en'] as const
export type LanguageSetting = (typeof LANGUAGE_VALUES)[number]
export type ResolvedLanguage = 'zh-CN' | 'zh-TW' | 'en'

export interface VideoOptions {
  /** Longest video side in px, 0 = native resolution */
  maxSize: number
  /** Video bit rate in bits/s */
  bitRate: number
  /** Frame rate cap */
  maxFps: number
  /** Keep the device awake while mirroring */
  stayAwake: boolean
  /** Show physical touches on the device */
  showTouches: boolean
  /** Wake the device when the session starts */
  powerOn: boolean
  /** Synchronize the clipboard automatically */
  clipboardSync: boolean
}

export interface AppSettings {
  schemaVersion: number
  language: LanguageSetting
  themeMode: ThemeMode
  accent: AccentId
  video: VideoOptions
  connection: {
    autoReconnect: boolean
    killAdbOnExit: boolean
  }
  ui: {
    sidebarCollapsed: boolean
    showControlLabels: boolean
    animateStage: boolean
    /** Pop each device out into its own window as soon as it connects */
    autoDetach: boolean
  }
  plugins: PluginSettings
  paths: {
    /** Empty string = auto-detect from the bundled folder */
    adb: string
    /** Empty string = auto-detect */
    scrcpyDir: string
  }
  cli: {
    history: string[]
  }
  window: {
    x: number | null
    y: number | null
    width: number
    height: number
    maximized: boolean
  }
}

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K]
}

export interface PluginSettings {
  enabled: string[]
  /** Arbitrary data owned by each external plugin, keyed by plugin id */
  data: Record<string, unknown>
}

export type DeviceState = 'device' | 'unauthorized' | 'offline' | 'connecting' | 'unknown'
export type DeviceConnection = 'usb' | 'tcpip'

export interface DeviceInfo {
  serial: string
  state: DeviceState
  connection: DeviceConnection
  model?: string
  brand?: string
  androidVersion?: string
  sdk?: number
  resolution?: { width: number; height: number }
  battery?: number
  ip?: string
  product?: string
  /** Stable identity across USB / Wi-Fi for the same physical device */
  deviceKey?: string
}

export type SessionStatus = 'starting' | 'streaming' | 'error' | 'closed'

export interface SessionInfo {
  id: string
  serial: string
  deviceName: string
  model?: string
  androidVersion?: string
  width: number
  height: number
  codec?: string
  deviceKey?: string
  status: SessionStatus
  error?: string
  startedAt: number
  fps?: number
  bitRate?: number
  battery?: number
  dropped?: number
}

export interface VideoChunk {
  id: string
  kind: 'config' | 'key' | 'delta'
  pts: number
  data: Uint8Array
}

export type KeyAction = 'down' | 'up'

export type ControlCommand =
  | { type: 'key'; keycode: number; action: KeyAction; metastate?: number; repeat?: number }
  | {
      type: 'touch'
      action: 0 | 1 | 2
      x: number
      y: number
      screenWidth: number
      screenHeight: number
      pressure?: number
      pointerId?: number
      actionButton?: number
      buttons?: number
    }
  | {
      type: 'scroll'
      x: number
      y: number
      screenWidth: number
      screenHeight: number
      hscroll: number
      vscroll: number
      buttons?: number
    }
  | { type: 'backOrScreenOn'; action: KeyAction }
  | { type: 'expandNotifications' }
  | { type: 'expandSettings' }
  | { type: 'collapsePanels' }
  | { type: 'setDisplayPower'; on: boolean }
  | { type: 'rotate' }
  | { type: 'injectText'; text: string }
  | { type: 'setClipboard'; text: string; paste: boolean; sequence: number }
  | { type: 'getClipboard'; copyKey: 0 | 1 | 2 }
  | { type: 'resetVideo' }
  | { type: 'startApp'; name: string }
  | { type: 'openHardKeyboardSettings' }

export interface Bootstrap {
  version: string
  settings: AppSettings
  systemLocale: string
  resolvedLocale: ResolvedLanguage
  resolvedTheme: 'light' | 'dark'
  scrcpyVersion: string | null
  adbVersion: string | null
  paths: {
    adb: string
    scrcpyDir: string
    scrcpyExe: string
    serverPath: string
    userData: string
    pluginsDir: string
  }
  platform: string
  isPackaged: boolean
}

export interface CliHint {
  /** Text inserted into the input */
  insert: string
  /** Human readable description */
  description: string
  group: 'scrcpy' | 'adb' | 'session'
}

export interface CliOutput {
  runId: string
  stream: 'stdout' | 'stderr' | 'meta'
  text: string
}

export interface CliExit {
  runId: string
  code: number | null
}

export interface ScreenshotResult {
  ok: boolean
  path?: string
  error?: string
}

export interface ConnectResult {
  ok: boolean
  error?: string
  session?: SessionInfo
}

export interface DetachState {
  id: string
  detached: boolean
}

export interface DetachResult {
  ok: boolean
  error?: string
}

export interface CliRunResult {
  runId: string
  ok: boolean
  error?: string
}

export interface AppApi {
  bootstrap: () => Promise<Bootstrap>
  updateSettings: (patch: DeepPartial<AppSettings>) => Promise<AppSettings>
  resetSettings: () => Promise<AppSettings>
  scanPlugins: () => Promise<InstalledPlugin[]>
  loadPlugin: (id: string) => Promise<PluginCode>
  listDevices: () => Promise<DeviceInfo[]>
  listSessions: () => Promise<SessionInfo[]>
  connect: (serial: string) => Promise<ConnectResult>
  reconnect: (id: string) => Promise<ConnectResult>
  disconnect: (id: string) => Promise<void>
  detachSession: (id: string) => Promise<DetachResult>
  attachSession: (id: string) => Promise<void>
  focusDetached: (id: string) => Promise<void>
  listDetached: () => Promise<string[]>
  onDetachState: (cb: (state: DetachState) => void) => () => void
  connectTcp: (address: string) => Promise<{ ok: boolean; error?: string; message?: string }>
  disconnectTcp: (address: string) => Promise<void>
  sendControl: (id: string, cmd: ControlCommand) => Promise<void>
  screenshot: (id: string) => Promise<ScreenshotResult>
  saveRecording: (data: Uint8Array, suggestedName: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>
  cliRun: (command: string) => Promise<CliRunResult>
  cliKill: (runId: string) => Promise<void>
  cliClearHistory: () => Promise<AppSettings>
  readClipboard: () => Promise<string>
  openPath: (path: string) => Promise<void>
  openPluginFolder: () => Promise<void>
  openExternal: (url: string) => Promise<void>
  onDevicesChanged: (cb: (devices: DeviceInfo[]) => void) => () => void
  onSession: (cb: (session: SessionInfo) => void) => () => void
  onVideoChunk: (cb: (chunk: VideoChunk) => void) => () => void
  onCliOutput: (cb: (output: CliOutput) => void) => () => void
  onCliExit: (cb: (exit: CliExit) => void) => () => void
  onThemeChanged: (cb: (theme: 'light' | 'dark') => void) => () => void
  onMaximized: (cb: (maximized: boolean) => void) => () => void
  onToast: (cb: (toast: { kind: 'info' | 'success' | 'error'; message: string; detail?: string }) => void) => () => void
  windowMinimize: () => void
  windowToggleMaximize: () => void
  windowClose: () => void
  focusWindow: () => Promise<void>
  fitDetachedWindow: (width: number, height: number) => Promise<void>
  saveTextFile: (suggestedName: string, content: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>
  openTextFile: () => Promise<{ ok: boolean; content?: string; path?: string; canceled?: boolean }>
  windowIsMaximized: () => Promise<boolean>
  setFullScreen: (fullscreen: boolean) => void
  relaunch: () => void
}

declare global {
  interface Window {
    api: AppApi
  }
}

export const ANDROID_KEY = {
  HOME: 3,
  BACK: 4,
  CALL: 5,
  ENDCALL: 6,
  VOLUME_UP: 24,
  VOLUME_DOWN: 25,
  POWER: 26,
  CAMERA: 27,
  MENU: 82,
  NOTIFICATION: 83,
  SEARCH: 84,
  MEDIA_PLAY_PAUSE: 85,
  MEDIA_STOP: 86,
  MEDIA_NEXT: 87,
  MEDIA_PREVIOUS: 88,
  WAKEUP: 224,
  SLEEP: 223,
  APP_SWITCH: 187,
  ENTER: 66,
  DEL: 67,
  TAB: 61,
  ESCAPE: 111,
  DPAD_UP: 19,
  DPAD_DOWN: 20,
  DPAD_LEFT: 21,
  DPAD_RIGHT: 22,
  MOVE_HOME: 122,
  MOVE_END: 123,
  PAGE_UP: 92,
  PAGE_DOWN: 93,
  SPACE: 62,
  PASTE: 279
} as const
