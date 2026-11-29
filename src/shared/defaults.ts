import type { AppSettings } from './types'
import { createDefaultTapAssistData } from './plugins'

export const defaultSettings: AppSettings = {
  schemaVersion: 1,
  language: 'system',
  themeMode: 'system',
  accent: 'ocean',
  video: {
    maxSize: 1280,
    bitRate: 8_000_000,
    maxFps: 60,
    stayAwake: true,
    showTouches: false,
    powerOn: true,
    clipboardSync: true
  },
  connection: {
    autoReconnect: true,
    killAdbOnExit: false
  },
  ui: {
    sidebarCollapsed: false,
    showControlLabels: true,
    animateStage: true,
    autoDetach: false
  },
  plugins: {
    enabled: [],
    tapAssist: createDefaultTapAssistData()
  },
  paths: {
    adb: '',
    scrcpyDir: ''
  },
  cli: {
    history: []
  },
  window: {
    x: null,
    y: null,
    width: 1320,
    height: 860,
    maximized: false
  }
}

export function cloneDefaults(): AppSettings {
  return JSON.parse(JSON.stringify(defaultSettings)) as AppSettings
}
