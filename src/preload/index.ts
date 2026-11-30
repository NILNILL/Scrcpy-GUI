import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppApi,
  Bootstrap,
  CliExit,
  CliOutput,
  ControlCommand,
  DeviceInfo,
  SessionInfo,
  VideoChunk
} from '@shared/types'
import type { InstalledPlugin, PluginCode } from '@shared/plugins'

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: AppApi = {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap') as Promise<Bootstrap>,
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  scanPlugins: () => ipcRenderer.invoke('plugins:scan') as Promise<InstalledPlugin[]>,
  loadPlugin: (id) => ipcRenderer.invoke('plugins:load', id) as Promise<PluginCode>,
  listDevices: () => ipcRenderer.invoke('devices:list') as Promise<DeviceInfo[]>,
  listSessions: () => ipcRenderer.invoke('session:list') as Promise<SessionInfo[]>,
  connect: (serial) => ipcRenderer.invoke('devices:connect', serial),
  reconnect: (id) => ipcRenderer.invoke('session:reconnect', id),
  disconnect: (id) => ipcRenderer.invoke('devices:disconnect', id),
  detachSession: (id) => ipcRenderer.invoke('detach:open', id),
  attachSession: (id) => ipcRenderer.invoke('detach:attach', id),
  focusDetached: (id) => ipcRenderer.invoke('detach:focus', id),
  listDetached: () => ipcRenderer.invoke('detach:list') as Promise<string[]>,
  connectTcp: (address) => ipcRenderer.invoke('devices:connect-tcp', address),
  disconnectTcp: (address) => ipcRenderer.invoke('devices:disconnect-tcp', address),
  sendControl: (id: string, cmd: ControlCommand) => ipcRenderer.invoke('session:control', id, cmd),
  screenshot: (id) => ipcRenderer.invoke('session:screenshot', id),
  saveRecording: (data, suggestedName) => ipcRenderer.invoke('recording:save', data, suggestedName),
  cliRun: (command) => ipcRenderer.invoke('cli:run', command),
  cliKill: (runId) => ipcRenderer.invoke('cli:kill', runId),
  cliClearHistory: () => ipcRenderer.invoke('cli:clear-history'),
  readClipboard: () => ipcRenderer.invoke('clipboard:read') as Promise<string>,
  openPath: (target) => ipcRenderer.invoke('path:open', target),
  openPluginFolder: () => ipcRenderer.invoke('plugins:open-folder'),
  openExternal: (url) => ipcRenderer.invoke('external:open', url),

  onDevicesChanged: (cb) => subscribe<DeviceInfo[]>('devices:changed', cb),
  onSession: (cb) => subscribe<SessionInfo>('session:state', cb),
  onDetachState: (cb) => subscribe<{ id: string; detached: boolean }>('detach:state', cb),
  onVideoChunk: (cb) => subscribe<VideoChunk>('session:video', cb),
  onCliOutput: (cb) => subscribe<CliOutput>('cli:output', cb),
  onCliExit: (cb) => subscribe<CliExit>('cli:exit', cb),
  onThemeChanged: (cb) => subscribe<'light' | 'dark'>('theme:changed', cb),
  onMaximized: (cb) => subscribe<boolean>('window:maximized', cb),
  onToast: (cb) => subscribe<{ kind: 'info' | 'success' | 'error'; message: string; detail?: string }>('toast', cb),

  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  windowClose: () => ipcRenderer.send('window:close'),
  focusWindow: () => ipcRenderer.invoke('window:focus'),
  fitDetachedWindow: (width, height) => ipcRenderer.invoke('window:fit-detached', width, height),
  saveTextFile: (suggestedName, content) => ipcRenderer.invoke('file:save-text', suggestedName, content),
  openTextFile: () => ipcRenderer.invoke('file:open-text'),
  windowIsMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  setFullScreen: (fullscreen: boolean) => ipcRenderer.send('window:set-fullscreen', fullscreen),
  relaunch: () => ipcRenderer.send('app:relaunch')
}

contextBridge.exposeInMainWorld('api', api)
