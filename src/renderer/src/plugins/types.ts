import type { InstalledPlugin, PluginManifest } from '@shared/plugins'
import type { SessionInfo } from '@shared/types'

export interface PluginHandle {
  destroy?: () => void
}

export interface DevicePluginContext {
  session: SessionInfo
  container: HTMLElement
  locale: string
  isActive: () => boolean
  focus: () => void
  sendTouch: (x: number, y: number, action: 'down' | 'up', pointerId?: number) => void
  sendKey: (keyCode: number, action: 'down' | 'up') => void
  getData: <T = unknown>() => T | null
  saveData: (data: unknown) => Promise<void>
  notify: (message: string, kind?: 'info' | 'success' | 'error') => void
  openSettings: () => void
}

export interface SettingsPluginContext {
  container: HTMLElement
  locale: string
  getData: <T = unknown>() => T | null
  saveData: (data: unknown) => Promise<void>
  notify: (message: string, kind?: 'info' | 'success' | 'error') => void
  saveTextFile: (suggestedName: string, content: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>
  openTextFile: () => Promise<{ ok: boolean; content?: string; path?: string; canceled?: boolean }>
}

export type DeviceMount = (ctx: DevicePluginContext) => PluginHandle | void
export type SettingsMount = (ctx: SettingsPluginContext) => PluginHandle | void

export interface LoadedPlugin {
  manifest: PluginManifest
  deviceMounts: DeviceMount[]
  settingsMounts: SettingsMount[]
}

export interface PluginModuleApi {
  manifest: PluginManifest
  addStyle: (css: string) => void
  registerDeviceOverlay: (mount: DeviceMount) => void
  registerSettings: (mount: SettingsMount) => void
}

export interface PluginHostValue {
  plugins: InstalledPlugin[]
  loaded: LoadedPlugin[]
  loading: boolean
  errors: Record<string, string>
  folder: string
  refresh: () => Promise<void>
  setEnabled: (id: string, enabled: boolean) => Promise<void>
  openFolder: () => Promise<void>
  getData: (pluginId: string) => unknown
  saveData: (pluginId: string, data: unknown) => Promise<void>
}
