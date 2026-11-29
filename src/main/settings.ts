import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { cloneDefaults, defaultSettings } from '@shared/defaults'
import type { AppSettings, DeepPartial, TapAssistData, TapScheme } from '@shared/types'
import { ACCENT_IDS, LANGUAGE_VALUES, THEME_MODES } from '@shared/types'
import { PLUGIN_REGISTRY, createDefaultTapAssistData } from '@shared/plugins'

let cache: AppSettings | null = null
let filePath = ''

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function merge<T>(base: T, patch: unknown): T {
  if (!isPlainObject(patch)) return base
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    const current = (base as Record<string, unknown>)[key]
    if (isPlainObject(value) && isPlainObject(current)) {
      out[key] = merge(current, value)
    } else if (Array.isArray(value)) {
      out[key] = [...value]
    } else {
      out[key] = value
    }
  }
  return out as T
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.min(max, Math.max(min, n))
}

function sanitizeTapAssist(input: TapAssistData | undefined): TapAssistData {
  const fallback = createDefaultTapAssistData()
  if (!input || typeof input !== 'object') return fallback

  const schemes: TapScheme[] = []
  const seenSchemeIds = new Set<string>()
  const rawSchemes = Array.isArray(input.schemes) ? input.schemes.slice(0, 40) : []
  for (const item of rawSchemes) {
    if (!item || typeof item !== 'object') continue
    const id = typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : ''
    if (!id || seenSchemeIds.has(id)) continue
    seenSchemeIds.add(id)
    const buttons = []
    const seenButtonIds = new Set<string>()
    const rawButtons = Array.isArray(item.buttons) ? item.buttons.slice(0, 60) : []
    for (const button of rawButtons) {
      if (!button || typeof button !== 'object') continue
      const buttonId = typeof button.id === 'string' && button.id ? button.id.slice(0, 64) : ''
      if (!buttonId || seenButtonIds.has(buttonId)) continue
      seenButtonIds.add(buttonId)
      const label = typeof button.label === 'string' ? button.label.trim().slice(0, 8) : ''
      if (!label) continue
      buttons.push({
        id: buttonId,
        label,
        x: clampNumber(button.x, 0.02, 0.98, 0.5),
        y: clampNumber(button.y, 0.02, 0.98, 0.5)
      })
    }
    schemes.push({
      id,
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 40) : 'Scheme',
      buttons,
      updatedAt: clampNumber(item.updatedAt, 0, Number.MAX_SAFE_INTEGER, 0)
    })
  }
  if (schemes.length === 0) schemes.push(fallback.schemes[0])

  const schemeIds = new Set(schemes.map((scheme) => scheme.id))
  const selectedSchemeId = schemeIds.has(input.selectedSchemeId) ? input.selectedSchemeId : schemes[0].id
  const deviceSchemes: Record<string, string> = {}
  if (input.deviceSchemes && typeof input.deviceSchemes === 'object') {
    for (const [key, value] of Object.entries(input.deviceSchemes)) {
      if (typeof key === 'string' && typeof value === 'string' && schemeIds.has(value)) {
        deviceSchemes[key.slice(0, 128)] = value
      }
    }
  }
  const knownDevices: Record<string, { name: string; lastSeen: number }> = {}
  if (input.knownDevices && typeof input.knownDevices === 'object') {
    for (const [key, value] of Object.entries(input.knownDevices)) {
      if (typeof key !== 'string' || !value || typeof value !== 'object') continue
      const item = value as { name?: unknown; lastSeen?: unknown }
      knownDevices[key.slice(0, 128)] = {
        name: typeof item.name === 'string' ? item.name.slice(0, 80) : key.slice(0, 80),
        lastSeen: clampNumber(item.lastSeen, 0, Number.MAX_SAFE_INTEGER, 0)
      }
    }
  }
  return { schemes, selectedSchemeId, deviceSchemes, knownDevices }
}

function sanitize(input: AppSettings): AppSettings {  const s = input
  if (!LANGUAGE_VALUES.includes(s.language)) s.language = 'system'
  if (!THEME_MODES.includes(s.themeMode)) s.themeMode = 'system'
  if (!ACCENT_IDS.includes(s.accent)) s.accent = 'ocean'

  s.video.maxSize = s.video.maxSize === 0 ? 0 : clampNumber(s.video.maxSize, 320, 4096, defaultSettings.video.maxSize)
  s.video.bitRate = clampNumber(s.video.bitRate, 1_000_000, 100_000_000, defaultSettings.video.bitRate)
  s.video.maxFps = clampNumber(s.video.maxFps, 15, 144, defaultSettings.video.maxFps)
  s.video.stayAwake = !!s.video.stayAwake
  s.video.showTouches = !!s.video.showTouches
  s.video.powerOn = !!s.video.powerOn
  s.video.clipboardSync = !!s.video.clipboardSync

  s.connection.autoReconnect = !!s.connection.autoReconnect
  s.connection.killAdbOnExit = !!s.connection.killAdbOnExit

  s.ui.sidebarCollapsed = !!s.ui.sidebarCollapsed
  s.ui.showControlLabels = !!s.ui.showControlLabels
  s.ui.animateStage = !!s.ui.animateStage
  s.ui.autoDetach = !!s.ui.autoDetach

  if (!s.plugins || typeof s.plugins !== 'object') {
    s.plugins = { enabled: [], tapAssist: createDefaultTapAssistData() }
  }
  const pluginIds = new Set(PLUGIN_REGISTRY.map((plugin) => plugin.id))
  s.plugins.enabled = Array.isArray(s.plugins.enabled) ? [...new Set(s.plugins.enabled.filter((id) => typeof id === 'string' && pluginIds.has(id)))] : []
  s.plugins.tapAssist = sanitizeTapAssist(s.plugins.tapAssist)

  s.paths.adb = typeof s.paths.adb === 'string' ? s.paths.adb : ''
  s.paths.scrcpyDir = typeof s.paths.scrcpyDir === 'string' ? s.paths.scrcpyDir : ''
  s.cli.history = Array.isArray(s.cli.history) ? s.cli.history.filter((h) => typeof h === 'string').slice(-100) : []

  s.window.width = clampNumber(s.window.width, 960, 6000, defaultSettings.window.width)
  s.window.height = clampNumber(s.window.height, 640, 4000, defaultSettings.window.height)
  s.window.x = typeof s.window.x === 'number' && Number.isFinite(s.window.x) ? s.window.x : null
  s.window.y = typeof s.window.y === 'number' && Number.isFinite(s.window.y) ? s.window.y : null
  s.window.maximized = !!s.window.maximized
  s.schemaVersion = 1
  return s
}

export function settingsFile(): string {
  if (!filePath) filePath = path.join(app.getPath('userData'), 'settings.json')
  return filePath
}

export function initSettings(): AppSettings {
  filePath = path.join(app.getPath('userData'), 'settings.json')
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
  } catch {
    /* ignore */
  }
  let loaded: AppSettings = cloneDefaults()
  try {
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'))
      loaded = merge(cloneDefaults(), raw)
    }
  } catch (error) {
    try {
      fs.copyFileSync(filePath, `${filePath}.corrupt-${Date.now()}.bak`)
    } catch {
      /* ignore */
    }
    console.error('Failed to read settings, falling back to defaults', error)
  }
  cache = sanitize(loaded)
  persist()
  return cache
}

export function getSettings(): AppSettings {
  if (!cache) return initSettings()
  return cache
}

export function updateSettings(patch: DeepPartial<AppSettings>): AppSettings {
  const next = merge(getSettings(), patch)
  cache = sanitize(next)
  persist()
  return cache
}

export function resetSettings(): AppSettings {
  cache = cloneDefaults()
  persist()
  return cache
}

function persist(): void {
  if (!cache) return
  try {
    const tmp = `${filePath}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8')
    fs.renameSync(tmp, filePath)
  } catch (error) {
    console.error('Failed to persist settings', error)
  }
}
