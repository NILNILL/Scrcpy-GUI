import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, screen, shell } from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { AdbClient } from './adb'
import { CliRunner } from './cli'
import { getSettings, initSettings, resetSettings, updateSettings } from './settings'
import { resolvePaths, type ResolvedPaths } from './paths'
import { ScrcpySession } from './scrcpy-session'
import type {
  AppSettings,
  ControlCommand,
  DeepPartial,
  DeviceInfo,
  DetachResult,
  ResolvedLanguage,
  SessionInfo,
  VideoChunk
} from '@shared/types'
import { APP_VERSION, SCRCPY_TARGET_VERSION } from '@shared/types'
import { PLUGIN_API_VERSION, type InstalledPlugin, type PluginCode, type PluginManifest } from '@shared/plugins'

let mainWindow: BrowserWindow | null = null
let paths: ResolvedPaths
let adb: AdbClient
let cliRunner: CliRunner
let scrcpyVersion: string | null = null
let adbVersion: string | null = null
let devicePollTimer: NodeJS.Timeout | null = null
let lastDevicesJson = ''
const detailsCache = new Map<string, { at: number; model?: string; brand?: string; androidVersion?: string; sdk?: number; resolution?: { width: number; height: number }; battery?: number; serialno?: string; androidId?: string }>()
const sessions = new Map<string, ScrcpySession>()
const reconnectAttempts = new Map<string, number>()
const detachedWindows = new Map<string, BrowserWindow>()

const isDev = !app.isPackaged

app.setAppUserModelId('com.scrcpygui.app')
app.setName('Scrcpy-GUI')

function appIconPath(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'icon.png') : path.join(app.getAppPath(), 'build/icon.png')
}

function pluginsDir(): string {
  const dir = path.join(app.getPath('userData'), 'plugins')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

function pluginRoots(): string[] {
  const roots = [path.join(path.dirname(app.getPath('exe')), 'plugins'), pluginsDir()]
  return [...new Set(roots.map((root) => path.resolve(root)))]
}

const MIN_PLUGIN_REVISIONS: Record<string, number> = { 'tap-keyboard': 3 }

function isSupportedPlugin(manifest: PluginManifest): boolean {
  return manifest.revision >= (MIN_PLUGIN_REVISIONS[manifest.id] ?? 0)
}

function readPluginManifest(folderPath: string): PluginManifest | null {
  try {
    const manifestPath = path.join(folderPath, 'plugin.json')
    if (!fs.existsSync(manifestPath)) return null
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, unknown>
    if (raw.apiVersion !== PLUGIN_API_VERSION) return null
    if (typeof raw.id !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(raw.id)) return null
    if (typeof raw.entry !== 'string' || !raw.entry || path.isAbsolute(raw.entry)) return null
    const entryPath = path.resolve(folderPath, raw.entry)
    if (!entryPath.startsWith(path.resolve(folderPath) + path.sep)) return null
    if (!fs.existsSync(entryPath) || !fs.statSync(entryPath).isFile()) return null
    const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '')
    return {
      id: raw.id,
      name: text(raw.name, 80) || raw.id,
      version: text(raw.version, 32) || '0.0.0',
      author: text(raw.author, 80) || 'unknown',
      description: text(raw.description, 300),
      entry: raw.entry,
      apiVersion: PLUGIN_API_VERSION,
      revision: Number.isFinite(Number(raw.revision)) ? Math.max(0, Number(raw.revision)) : 0
    }
  } catch {
    return null
  }
}

function scanPlugins(): InstalledPlugin[] {
  const enabled = new Set(getSettings().plugins.enabled)
  const byId = new Map<string, InstalledPlugin>()
  for (const dir of pluginRoots()) {
    let entries: fs.Dirent[] = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const folderPath = path.join(dir, entry.name)
      const manifest = readPluginManifest(folderPath)
      if (!manifest || !isSupportedPlugin(manifest)) continue
      const existing = byId.get(manifest.id)
      if (!existing || manifest.revision > existing.manifest.revision) {
        byId.set(manifest.id, { manifest, folder: entry.name, enabled: enabled.has(manifest.id) })
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.manifest.name.localeCompare(b.manifest.name))
}

function loadPluginCode(id: string): PluginCode {
  let best: { manifest: PluginManifest; path: string } | null = null
  for (const dir of pluginRoots()) {
    let entries: fs.Dirent[] = []
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const folderPath = path.join(dir, entry.name)
      const manifest = readPluginManifest(folderPath)
      if (!manifest || manifest.id !== id || !isSupportedPlugin(manifest)) continue
      if (!best || manifest.revision > best.manifest.revision) best = { manifest, path: folderPath }
    }
  }
  if (!best) throw new Error('PLUGIN_NOT_FOUND')
  const entryPath = path.resolve(best.path, best.manifest.entry)
  if (!entryPath.startsWith(path.resolve(best.path) + path.sep)) throw new Error('Invalid plugin entry path')
  const stat = fs.statSync(entryPath)
  if (stat.size > 2 * 1024 * 1024) throw new Error('Plugin entry is too large')
  return { manifest: best.manifest, code: fs.readFileSync(entryPath, 'utf8') }
}

function resolveLocale(setting: AppSettings['language']): ResolvedLanguage {
  if (setting !== 'system') return setting
  const locale = (app.getLocale() || 'en').toLowerCase()
  if (locale.startsWith('zh')) {
    if (locale.includes('tw') || locale.includes('hk') || locale.includes('mo') || locale.includes('hant')) return 'zh-TW'
    return 'zh-CN'
  }
  return 'en'
}

function getBundledOrExternalPaths(): ResolvedPaths {
  return resolvePaths(getSettings())
}

function ensurePathObjects(): void {
  paths = getBundledOrExternalPaths()
  adb = new AdbClient(paths.adb)
}

function detectVersions(): void {
  try {
    execFile(paths.scrcpyExe, ['--version'], { windowsHide: true, timeout: 10_000 }, (error, stdout) => {
      if (!error) {
        const match = String(stdout).match(/scrcpy\s+([0-9.]+)/i)
        scrcpyVersion = match ? match[1] : null
      } else {
        scrcpyVersion = null
      }
    })
  } catch (error) {
    console.warn('Could not run scrcpy.exe --version', error)
    scrcpyVersion = null
  }
  adb
    .version()
    .then((v) => {
      adbVersion = v
    })
    .catch(() => {
      adbVersion = null
    })
}

function broadcast(channel: string, payload?: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

function emitDetach(id: string, detached: boolean): void {
  broadcast('detach:state', { id, detached })
}

function openDetached(id: string): DetachResult {
  const session = sessions.get(id)
  if (!session) return { ok: false, error: 'SESSION_NOT_FOUND' }
  const existing = detachedWindows.get(id)
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    return { ok: true }
  }

  const workArea = screen.getPrimaryDisplay().workAreaSize
  const win = new BrowserWindow({
    width: Math.min(480, Math.max(340, workArea.width - 80)),
    height: Math.min(920, Math.max(480, workArea.height - 80)),
    minWidth: 340,
    minHeight: 480,
    show: false,
    frame: false,
    roundedCorners: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0b0e14' : '#f2f5fc',
    title: `Scrcpy-GUI — ${session.info.deviceName}`,
    icon: appIconPath(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  })

  detachedWindows.set(id, win)
  win.center()
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.show()
  })
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      if (detachedWindows.get(id) === win) {
        sessions.get(id)?.sendControl({ type: 'resetVideo' })
      }
    }, 300)
  })
  win.on('closed', () => {
    if (detachedWindows.get(id) === win) {
      detachedWindows.delete(id)
      emitDetach(id, false)
    }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('did-fail-load', (_event, code, description) => {
    console.warn(`Detached window failed to load (${code}): ${description}`)
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    const url = new URL(process.env['ELECTRON_RENDERER_URL'])
    url.searchParams.set('detached', id)
    void win.loadURL(url.toString())
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'), { query: { detached: id } })
  }

  emitDetach(id, true)
  return { ok: true }
}

function closeDetached(id: string): void {
  const win = detachedWindows.get(id)
  if (!win) return
  detachedWindows.delete(id)
  if (!win.isDestroyed()) win.destroy()
  emitDetach(id, false)
  setTimeout(() => sessions.get(id)?.sendControl({ type: 'resetVideo' }), 350)
}

function focusDetached(id: string): void {
  const win = detachedWindows.get(id)
  if (!win || win.isDestroyed()) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function broadcastSession(session: SessionInfo): void {
  broadcast('session:state', session)
}

async function enrichDevices(list: DeviceInfo[]): Promise<DeviceInfo[]> {
  const now = Date.now()
  const result: DeviceInfo[] = []
  for (const device of list) {
    if (device.state !== 'device') {
      result.push(device)
      continue
    }
    let cached = detailsCache.get(device.serial)
    if (!cached || now - cached.at > 25_000) {
      try {
        const details = await adb.getDetails(device.serial)
        cached = { at: now, ...details }
        detailsCache.set(device.serial, cached)
      } catch {
        cached = detailsCache.get(device.serial)
      }
    }
    result.push({
      ...device,
      model: cached?.model || device.model,
      brand: cached?.brand,
      androidVersion: cached?.androidVersion,
      sdk: cached?.sdk,
      resolution: cached?.resolution,
      battery: cached?.battery,
      deviceKey: cached?.serialno || cached?.androidId || device.serial
    })
  }
  return result
}

async function pollDevices(): Promise<void> {
  try {
    const raw = await adb.listDevices()
    const devices = await enrichDevices(raw)
    const json = JSON.stringify(devices)
    if (json !== lastDevicesJson) {
      lastDevicesJson = json
      broadcast('devices:changed', devices)
    }
  } catch (error) {
    if (lastDevicesJson !== '__error__') {
      lastDevicesJson = '__error__'
      broadcast('devices:changed', [])
      const message = error instanceof Error ? error.message : String(error)
      console.warn('adb polling failed:', message)
    }
  }
}

function startPolling(): void {
  if (devicePollTimer) clearInterval(devicePollTimer)
  void pollDevices()
  devicePollTimer = setInterval(() => {
    void pollDevices()
  }, 3000)
}

function attachSession(session: ScrcpySession): void {
  sessions.set(session.id, session)
  session.on('state', (info: SessionInfo) => {
    broadcastSession(info)
    if (info.battery !== undefined) {
      const cached = detailsCache.get(session.info.serial)
      if (cached) detailsCache.set(session.info.serial, { ...cached, battery: info.battery })
    }
    if (info.status === 'streaming') {
      reconnectAttempts.set(info.serial, 0)
    }
    if (info.status === 'error' && getSettings().connection.autoReconnect) {
      const attempts = reconnectAttempts.get(info.serial) ?? 0
      if (attempts < 2) {
        reconnectAttempts.set(info.serial, attempts + 1)
        setTimeout(() => {
          if (!sessions.has(session.id)) return
          void disconnectSession(session.id).then(() => connectSession(info.serial))
        }, 1800)
      }
    }
  })
  session.on('video', (chunk: VideoChunk) => {
    broadcast('session:video', chunk)
  })
  session.on('clipboard', (text: string) => {
    if (getSettings().video.clipboardSync && text) {
      clipboard.writeText(text)
    }
  })
  session.on('log', (line: string) => {
    if (isDev) console.log(`[${session.id}] ${line}`)
  })
}

async function connectSession(serial: string): Promise<{ ok: boolean; error?: string; session?: SessionInfo }> {
  const existing = Array.from(sessions.values()).find((s) => s.id === serial)
  if (existing) {
    if (existing.info.status === 'streaming' || existing.info.status === 'starting') {
      return { ok: true, session: existing.info }
    }
    await existing.stop()
    sessions.delete(existing.id)
  }

  let details: DeviceInfo | undefined
  try {
    const devices = await enrichDevices(await adb.listDevices())
    details = devices.find((d) => d.serial === serial)
  } catch {
    /* ignore */
  }

  if (details && details.state === 'unauthorized') {
    return { ok: false, error: 'UNAUTHORIZED' }
  }
  if (details && (details.state === 'offline' || details.state === 'unknown')) {
    return { ok: false, error: 'OFFLINE' }
  }

  const session = new ScrcpySession({
    id: serial,
    serial,
    adb,
    serverPath: paths.serverPath,
    serverVersion: scrcpyVersion || SCRCPY_TARGET_VERSION,
    video: getSettings().video,
    deviceName: details?.model || serial,
    model: details?.model,
    androidVersion: details?.androidVersion,
    battery: details?.battery,
    deviceKey: details?.deviceKey || serial
  })
  attachSession(session)

  try {
    await session.start()
    if (getSettings().ui.autoDetach) {
      setTimeout(() => openDetached(session.id), 200)
    }
    return { ok: true, session: session.info }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    session.failWith(message)
    return { ok: false, error: message }
  }
}

async function disconnectSession(id: string): Promise<void> {
  const session = sessions.get(id)
  if (!session) {
    closeDetached(id)
    return
  }
  await session.stop()
  sessions.delete(id)
  closeDetached(id)
}

async function reconnectSession(id: string): Promise<{ ok: boolean; error?: string; session?: SessionInfo }> {
  const session = sessions.get(id)
  if (!session) return { ok: false, error: 'SESSION_NOT_FOUND' }
  const serial = session.info.serial
  await session.stop()
  sessions.delete(id)
  return connectSession(serial)
}

async function captureScreenshot(id: string): Promise<{ ok: boolean; path?: string; error?: string }> {
  const session = sessions.get(id)
  if (!session) return { ok: false, error: 'Session not found' }
  try {
    const png = await adb.screencap(session.info.serial)
    if (!png || png.length === 0) return { ok: false, error: 'Empty screenshot received from the device' }
    fs.mkdirSync(paths.screenshotsDir, { recursive: true })
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .slice(0, 19)
    const model = (session.info.model || 'device').replace(/[<>:"/\\|?*\s]+/g, '_')
    const filePath = path.join(paths.screenshotsDir, `${model}_${stamp}.png`)
    fs.writeFileSync(filePath, png)
    return { ok: true, path: filePath }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, error: message }
  }
}

function registerIpc(): void {
  ipcMain.handle('app:bootstrap', async () => {
    const settings = getSettings()
    return {
      version: APP_VERSION,
      settings,
      systemLocale: app.getLocale(),
      resolvedLocale: resolveLocale(settings.language),
      resolvedTheme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
      scrcpyVersion: scrcpyVersion || null,
      adbVersion: adbVersion || null,
      paths: {
        adb: paths.adb,
        scrcpyDir: paths.scrcpyDir,
        scrcpyExe: paths.scrcpyExe,
        serverPath: paths.serverPath,
        userData: paths.userData,
        pluginsDir: pluginsDir()
      },
      platform: process.platform,
      isPackaged: app.isPackaged
    }
  })

  ipcMain.handle('settings:update', (_event, patch: DeepPartial<AppSettings>) => {
    const before = getSettings()
    const next = updateSettings(patch)
    nativeTheme.themeSource = next.themeMode
    if (before.paths.scrcpyDir !== next.paths.scrcpyDir || before.paths.adb !== next.paths.adb) {
      ensurePathObjects()
      detectVersions()
      lastDevicesJson = ''
      void pollDevices()
    }
    return next
  })

  ipcMain.handle('settings:reset', () => {
    const next = resetSettings()
    nativeTheme.themeSource = next.themeMode
    ensurePathObjects()
    detectVersions()
    return next
  })

  ipcMain.handle('devices:list', async () => {
    try {
      return await enrichDevices(await adb.listDevices())
    } catch {
      return []
    }
  })

  ipcMain.handle('plugins:scan', () => scanPlugins())
  ipcMain.handle('plugins:load', (_event, id: string) => loadPluginCode(id))
  ipcMain.handle('plugins:open-folder', async () => {
    const dir = pluginsDir()
    await shell.openPath(dir)
  })

  ipcMain.handle('devices:connect', async (_event, serial: string) => connectSession(serial))
  ipcMain.handle('session:list', () => Array.from(sessions.values()).map((session) => session.info))
  ipcMain.handle('session:reconnect', async (_event, id: string) => reconnectSession(id))
  ipcMain.handle('devices:disconnect', async (_event, id: string) => {
    await disconnectSession(id)
  })

  ipcMain.handle('detach:open', (_event, id: string) => openDetached(id))
  ipcMain.handle('detach:attach', (_event, id: string) => {
    closeDetached(id)
  })
  ipcMain.handle('detach:focus', (_event, id: string) => {
    focusDetached(id)
  })
  ipcMain.handle('detach:list', () => Array.from(detachedWindows.keys()))

  ipcMain.handle('devices:connect-tcp', async (_event, address: string) => {
    const cleaned = address.trim()
    if (!/^[a-zA-Z0-9.\-:]+$/.test(cleaned)) return { ok: false, error: 'INVALID_ADDRESS' }
    const target = cleaned.includes(':') ? cleaned : `${cleaned}:5555`
    const result = await adb.connectTcp(target)
    const output = `${result.stdout}${result.stderr}`.trim()
    if (result.code !== 0) return { ok: false, error: output || 'ADB_CONNECT_FAILED' }
    lastDevicesJson = ''
    await pollDevices()
    return { ok: true, message: output }
  })

  ipcMain.handle('devices:disconnect-tcp', async (_event, address: string) => {
    await adb.disconnectTcp(address)
    lastDevicesJson = ''
    await pollDevices()
  })

  ipcMain.handle('session:control', (_event, id: string, cmd: ControlCommand) => {
    sessions.get(id)?.sendControl(cmd)
  })

  ipcMain.handle('session:screenshot', async (_event, id: string) => captureScreenshot(id))

  ipcMain.handle('recording:save', async (_event, data: Uint8Array, suggestedName: string) => {
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow
    const videosDir = path.join(app.getPath('videos'), 'Scrcpy-GUI')
    fs.mkdirSync(videosDir, { recursive: true })
    const result = await dialog.showSaveDialog(win!, {
      title: 'Save recording',
      defaultPath: path.join(videosDir, suggestedName || `scrcpy-${Date.now()}.webm`),
      filters: [{ name: 'WebM video', extensions: ['webm'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    fs.writeFileSync(result.filePath, Buffer.from(data))
    return { ok: true, path: result.filePath }
  })

  ipcMain.handle('cli:run', (_event, command: string) => cliRunner.run(command))
  ipcMain.handle('cli:kill', (_event, runId: string) => {
    cliRunner.kill(runId)
  })
  ipcMain.handle('cli:clear-history', () => updateSettings({ cli: { history: [] } }))

  ipcMain.handle('path:open', (_event, target: string) => shell.openPath(target))
  ipcMain.handle('clipboard:read', () => clipboard.readText())
  ipcMain.handle('external:open', (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) return shell.openExternal(url)
    return Promise.resolve()
  })

  ipcMain.on('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })
  ipcMain.on('window:toggle-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  ipcMain.on('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })

  ipcMain.handle('window:focus', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    win.webContents.focus()
  })

  ipcMain.handle('window:fit-detached', (event, width: number, height: number) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed() || !width || !height) return
    const workArea = screen.getDisplayMatching(win.getBounds()).workArea
    const chromeHeight = 190
    const chromeWidth = 32
    const maxWidth = Math.min(workArea.width - 24, 1280)
    const maxHeight = Math.min(workArea.height - 24, 1000)
    let nextWidth = maxWidth
    let nextHeight = Math.round((nextWidth * height) / width) + chromeHeight
    if (height >= width) {
      nextHeight = maxHeight
      nextWidth = Math.round(((nextHeight - chromeHeight) * width) / height) + chromeWidth
    }
    if (nextHeight > maxHeight) {
      nextHeight = maxHeight
      nextWidth = Math.round(((nextHeight - chromeHeight) * width) / height) + chromeWidth
    }
    if (nextWidth > maxWidth) {
      nextWidth = maxWidth
      nextHeight = Math.round(((nextWidth - chromeWidth) * height) / width) + chromeHeight
    }
    nextWidth = Math.max(420, Math.round(nextWidth))
    nextHeight = Math.max(520, Math.round(nextHeight))
    win.setBounds(
      {
        x: Math.round(workArea.x + (workArea.width - nextWidth) / 2),
        y: Math.round(workArea.y + (workArea.height - nextHeight) / 2),
        width: nextWidth,
        height: nextHeight
      },
      true
    )
  })

  ipcMain.handle('file:save-text', async (event, suggestedName: string, content: string) => {
    if (typeof content !== 'string' || content.length > 4 * 1024 * 1024) return { ok: false }
    const name = path.basename(typeof suggestedName === 'string' && suggestedName ? suggestedName : 'mapping.json')
    const safeName = name.toLowerCase().endsWith('.json') ? name : `${name}.json`
    const owner = BrowserWindow.fromWebContents(event.sender)
    const options = {
      title: '保存按键映射',
      defaultPath: path.join(app.getPath('documents'), safeName),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    }
    const result = owner ? await dialog.showSaveDialog(owner, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    try {
      fs.writeFileSync(result.filePath, content, 'utf8')
      return { ok: true, path: result.filePath }
    } catch {
      return { ok: false }
    }
  })

  ipcMain.handle('file:open-text', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: '导入按键映射',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    }
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return { ok: false, canceled: true }
    try {
      const filePath = result.filePaths[0]
      if (fs.statSync(filePath).size > 4 * 1024 * 1024) return { ok: false }
      return { ok: true, path: filePath, content: fs.readFileSync(filePath, 'utf8') }
    } catch {
      return { ok: false }
    }
  })
  ipcMain.handle('window:is-maximized', (event) => BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false)
  ipcMain.on('window:set-fullscreen', (event, fullscreen: boolean) => {
    BrowserWindow.fromWebContents(event.sender)?.setFullScreen(Boolean(fullscreen))
  })
  ipcMain.on('app:relaunch', () => {
    app.relaunch()
    app.exit(0)
  })
}

function buildMenu(): void {
  const menu = Menu.buildFromTemplate([
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    }
  ])
  Menu.setApplicationMenu(menu)
}

function createWindow(): void {
  const settings = getSettings()
  const bounds = settings.window
  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x ?? undefined,
    y: bounds.y ?? undefined,
    minWidth: 1000,
    minHeight: 660,
    show: false,
    frame: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f1218' : '#f4f6fb',
    roundedCorners: true,
    title: 'Scrcpy-GUI',
    icon: appIconPath(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  })

  if (bounds.maximized) mainWindow.maximize()

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('maximize', () => broadcast('window:maximized', true))
  mainWindow.on('unmaximize', () => broadcast('window:maximized', false))
  mainWindow.on('enter-full-screen', () => broadcast('window:fullscreen', true))
  mainWindow.on('leave-full-screen', () => broadcast('window:fullscreen', false))

  let saveTimer: NodeJS.Timeout | null = null
  const persistBounds = (): void => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      if (mainWindow.isFullScreen()) return
      const maximized = mainWindow.isMaximized()
      if (!maximized && !mainWindow.isMinimized()) {
        const b = mainWindow.getBounds()
        updateSettings({ window: { x: b.x, y: b.y, width: b.width, height: b.height, maximized: false } })
      } else {
        updateSettings({ window: { ...getSettings().window, maximized } })
      }
    }, 450)
  }
  mainWindow.on('resize', persistBounds)
  mainWindow.on('move', persistBounds)
  mainWindow.on('maximize', persistBounds)
  mainWindow.on('unmaximize', persistBounds)

  mainWindow.on('closed', () => {
    mainWindow = null
    for (const win of detachedWindows.values()) {
      if (!win.isDestroyed()) win.destroy()
    }
    detachedWindows.clear()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const current = mainWindow?.webContents.getURL() ?? ''
    if (url !== current && !url.startsWith('file://')) event.preventDefault()
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    initSettings()
    const settings = getSettings()
    nativeTheme.themeSource = settings.themeMode
    ensurePathObjects()
    detectVersions()
    buildMenu()

    cliRunner = new CliRunner(
      () => paths,
      (payload) => broadcast('cli:output', payload),
      (payload) => broadcast('cli:exit', payload)
    )

    registerIpc()
    createWindow()
    startPolling()

    nativeTheme.on('updated', () => {
      const dark = nativeTheme.shouldUseDarkColors
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) win.setBackgroundColor(dark ? '#0b0e14' : '#f2f5fc')
      }
      broadcast('theme:changed', dark ? 'dark' : 'light')
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('before-quit', () => {
    if (devicePollTimer) clearInterval(devicePollTimer)
    cliRunner?.killAll()
    for (const session of sessions.values()) {
      void session.stop()
    }
    if (getSettings().connection.killAdbOnExit) {
      void adb?.killServer()
    }
  })
}
