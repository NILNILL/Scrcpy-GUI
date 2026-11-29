import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { cloneDefaults, defaultSettings } from '@shared/defaults'
import type { AppSettings, DeepPartial } from '@shared/types'
import { ACCENT_IDS, LANGUAGE_VALUES, THEME_MODES } from '@shared/types'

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

function sanitize(input: AppSettings): AppSettings {
  const s = input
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
    s.plugins = { enabled: [], data: {} }
  }
  s.plugins.enabled = Array.isArray(s.plugins.enabled)
    ? [...new Set(s.plugins.enabled.filter((id): id is string => typeof id === 'string' && id.length > 0))]
    : []
  s.plugins.data = isPlainObject(s.plugins.data) ? (JSON.parse(JSON.stringify(s.plugins.data)) as Record<string, unknown>) : {}
  delete (s.plugins as unknown as { tapAssist?: unknown }).tapAssist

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
