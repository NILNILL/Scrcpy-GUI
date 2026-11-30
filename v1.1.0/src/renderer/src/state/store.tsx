import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import type {
  AppSettings,
  Bootstrap,
  ControlCommand,
  DeepPartial,
  DeviceInfo,
  ResolvedLanguage,
  SessionInfo
} from '@shared/types'
import { useI18n } from '../i18n'

export type View = 'home' | 'stage' | 'settings'
export type SettingsSection = 'general' | 'appearance' | 'mirror' | 'connection' | 'paths' | 'plugins' | 'cli' | 'about'
export type ThemeResolved = 'light' | 'dark'

export interface ToastItem {
  id: number
  kind: 'info' | 'success' | 'error'
  message: string
  detail?: string
}

interface AppContextValue {
  boot: Bootstrap
  settings: AppSettings
  devices: DeviceInfo[]
  sessions: SessionInfo[]
  sessionMap: Record<string, SessionInfo>
  focusedId: string | null
  fullscreenId: string | null
  detachedIds: string[]
  view: View
  settingsSection: SettingsSection
  theme: ThemeResolved
  locale: ResolvedLanguage
  toasts: ToastItem[]
  maximized: boolean
  drawerOpen: boolean
  setView: (view: View) => void
  openSettings: (section?: SettingsSection) => void
  setSettingsSection: (section: SettingsSection) => void
  setFocusedId: (id: string | null) => void
  setFullscreenId: (id: string | null) => void
  setDrawerOpen: (open: boolean) => void
  updateSettings: (patch: DeepPartial<AppSettings>) => Promise<AppSettings | null>
  resetAll: () => Promise<void>
  refreshDevices: () => Promise<void>
  connectDevice: (serial: string) => Promise<boolean>
  disconnectDevice: (id: string) => Promise<void>
  disconnectAll: () => Promise<void>
  connectTcp: (address: string) => Promise<boolean>
  sendControl: (id: string, command: ControlCommand) => void
  detachDevice: (id: string) => Promise<void>
  attachDevice: (id: string) => Promise<void>
  focusDetached: (id: string) => Promise<void>
  toast: (kind: ToastItem['kind'], message: string, detail?: string) => void
  dismissToast: (id: number) => void
}

const AppContext = createContext<AppContextValue | null>(null)

function mergeSettings(base: AppSettings, patch: DeepPartial<AppSettings>): AppSettings {
  const merge = (target: unknown, source: unknown): unknown => {
    if (Array.isArray(source)) return [...source]
    if (typeof source !== 'object' || source === null) return source
    const out: Record<string, unknown> = { ...(target as Record<string, unknown>) }
    for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
      if (value === undefined) continue
      if (Array.isArray(value)) out[key] = [...value]
      else if (typeof value === 'object' && value !== null && typeof out[key] === 'object' && out[key] !== null && !Array.isArray(out[key])) {
        out[key] = merge(out[key], value)
      } else out[key] = value
    }
    return out
  }
  return merge(base, patch) as AppSettings
}

let toastSeed = 0

export function AppProvider({ boot, children }: { boot: Bootstrap; children: ReactNode }): React.JSX.Element {
  const { t } = useI18n()
  const [settings, setSettings] = useState<AppSettings>(boot.settings)
  const [devices, setDevices] = useState<DeviceInfo[]>([])
  const [sessionMap, setSessionMap] = useState<Record<string, SessionInfo>>({})
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [fullscreenId, setFullscreenId] = useState<string | null>(null)
  const [detachedIds, setDetachedIds] = useState<string[]>([])
  const [view, setViewState] = useState<View>('home')
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general')
  const [theme, setTheme] = useState<ThemeResolved>(boot.resolvedTheme)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [maximized, setMaximized] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const toastTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>())
  const viewRef = useRef(view)
  viewRef.current = view
  const locale = boot.resolvedLocale

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id))
    const timer = toastTimers.current.get(id)
    if (timer) clearTimeout(timer)
    toastTimers.current.delete(id)
  }, [])

  const toast = useCallback(
    (kind: ToastItem['kind'], message: string, detail?: string) => {
      const id = ++toastSeed
      setToasts((prev) => [...prev.slice(-1), { id, kind, message, detail }])
      const timer = setTimeout(() => dismissToast(id), kind === 'error' ? 7000 : 4200)
      toastTimers.current.set(id, timer)
    },
    [dismissToast]
  )

  useEffect(() => {
    const timers = toastTimers.current
    return () => {
      for (const timer of timers.values()) clearTimeout(timer)
    }
  }, [])

  const setView = useCallback((next: View) => {
    setViewState(next)
    if (next !== 'stage') setDrawerOpen(false)
  }, [])

  const openSettings = useCallback((section: SettingsSection = 'general') => {
    setSettingsSection(section)
    setViewState('settings')
  }, [])

  const updateSettings = useCallback(
    async (patch: DeepPartial<AppSettings>): Promise<AppSettings | null> => {
      const optimistic = mergeSettings(settings, patch)
      setSettings(optimistic)
      try {
        const saved = await window.api.updateSettings(patch)
        setSettings(saved)
        return saved
      } catch (error) {
        toast('error', t('toast.error'), error instanceof Error ? error.message : String(error))
        setSettings(settings)
        return null
      }
    },
    [settings, t, toast]
  )

  const resetAll = useCallback(async (): Promise<void> => {
    try {
      const saved = await window.api.resetSettings()
      setSettings(saved)
      toast('success', t('toast.resetDone'))
    } catch (error) {
      toast('error', t('toast.error'), error instanceof Error ? error.message : String(error))
    }
  }, [t, toast])

  const refreshDevices = useCallback(async () => {    try {
      const list = await window.api.listDevices()
      setDevices(list)
    } catch {
      setDevices([])
    }
  }, [])

  const connectDevice = useCallback(
    async (serial: string): Promise<boolean> => {
      setViewState('stage')
      setFocusedId((prev) => prev ?? serial)
      try {
        const result = await window.api.connect(serial)
        if (!result.ok) {
          const key = `error.${result.error}` as const
          const translated = result.error ? t(key as never) : ''
          const message = translated && translated !== key ? translated : result.error || t('toast.connectFailed')
          toast('error', t('toast.connectFailed'), message)
          setViewState('home')
          return false
        }
        return true
      } catch (error) {
        toast('error', t('toast.connectFailed'), error instanceof Error ? error.message : String(error))
        setViewState('home')
        return false
      }
    },
    [t, toast]
  )

  const disconnectDevice = useCallback(
    async (id: string) => {
      await window.api.disconnect(id)
      setSessionMap((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
      setFocusedId((prev) => (prev === id ? null : prev))
    },
    [t, toast]
  )

  const disconnectAll = useCallback(async () => {
    const ids = Object.keys(sessionMap)
    await Promise.all(ids.map((id) => window.api.disconnect(id)))
    setSessionMap({})
    setFocusedId(null)
    setDetachedIds([])
    setViewState('home')
  }, [sessionMap])

  const connectTcp = useCallback(
    async (address: string): Promise<boolean> => {
      const result = await window.api.connectTcp(address)
      if (!result.ok) {
        const key = `error.${result.error}` as const
        const translated = result.error ? t(key as never) : ''
        toast('error', t('wireless.failed'), translated && translated !== key ? translated : result.error)
        return false
      }
      toast('success', t('toast.wirelessConnected'), result.message)
      await refreshDevices()
      return true
    },
    [refreshDevices, t, toast]
  )

  const sendControl = useCallback((id: string, command: ControlCommand) => {
    void window.api.sendControl(id, command)
  }, [])

  const detachDevice = useCallback(
    async (id: string) => {
      const result = await window.api.detachSession(id)
      if (!result.ok) {
        const detail = result.error === 'SESSION_NOT_FOUND' ? t('detach.sessionMissing') : result.error
        toast('error', t('toast.error'), detail)
      }
    },
    [t, toast]
  )

  const attachDevice = useCallback(async (id: string) => {
    await window.api.attachSession(id)
  }, [])

  const focusDetached = useCallback(async (id: string) => {
    await window.api.focusDetached(id)
  }, [])

  useEffect(() => {
    const unsubDevices = window.api.onDevicesChanged((list) => setDevices(list))
    const unsubSession = window.api.onSession((info) => {
      setSessionMap((prev) => {
        if (info.status === 'closed') {
          const next = { ...prev }
          delete next[info.id]
          return next
        }
        return { ...prev, [info.id]: info }
      })
      if (info.status === 'closed') {
        setDetachedIds((prev) => prev.filter((id) => id !== info.id))
      }
      if (info.status === 'streaming') {
        setFocusedId((prev) => prev ?? info.id)
      }
      if (info.status === 'error') {
        toast('error', t('stage.errorTitle'), info.error)
      }
    })
    const unsubDetach = window.api.onDetachState(({ id, detached }) => {
      setDetachedIds((prev) => (detached ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((value) => value !== id)))
    })
    const unsubTheme = window.api.onThemeChanged((next) => setTheme(next))
    const unsubMax = window.api.onMaximized((next) => setMaximized(next))
    const unsubToast = window.api.onToast((payload) => toast(payload.kind, payload.message, payload.detail))
    void refreshDevices()
    void window.api.listSessions().then((list) => {
      setSessionMap((prev) => {
        const next = { ...prev }
        for (const session of list) {
          if (!next[session.id]) next[session.id] = session
        }
        return next
      })
    })
    void window.api.listDetached().then(setDetachedIds)
    void window.api.windowIsMaximized().then(setMaximized)
    return () => {
      unsubDevices()
      unsubSession()
      unsubDetach()
      unsubTheme()
      unsubMax()
      unsubToast()
    }
  }, [refreshDevices, t, toast])

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.dataset.accent = settings.accent
    root.dataset.animations = settings.ui.animateStage ? 'on' : 'off'
    root.style.colorScheme = theme
  }, [theme, settings.accent, settings.ui.animateStage])

  const sessions = useMemo(() => {
    const list = Object.values(sessionMap)
    list.sort((a, b) => a.startedAt - b.startedAt)
    return list
  }, [sessionMap])

  useEffect(() => {
    const active = Boolean(fullscreenId)
    document.documentElement.dataset.fullscreen = active ? 'true' : 'false'
    window.api.setFullScreen(active)
    return () => {
      document.documentElement.dataset.fullscreen = 'false'
    }
  }, [fullscreenId])

  useEffect(() => {
    if (fullscreenId && !sessions.some((session) => session.id === fullscreenId)) {
      setFullscreenId(null)
    }
  }, [sessions, fullscreenId])

  useEffect(() => {
    if (!fullscreenId) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !document.querySelector('.modal-overlay')) {
        setFullscreenId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreenId])

  const value = useMemo<AppContextValue>(
    () => ({
      boot,
      settings,
      devices,
      sessions,
      sessionMap,
      focusedId,
      fullscreenId,
      detachedIds,
      view,
      settingsSection,
      theme,
      locale,
      toasts,
      maximized,
      drawerOpen,
      setView,
      openSettings,
      setSettingsSection,
      setFocusedId,
      setFullscreenId,
      setDrawerOpen,
      updateSettings,
      resetAll,
      refreshDevices,
      connectDevice,
      disconnectDevice,
      disconnectAll,
      connectTcp,
      sendControl,
      detachDevice,
      attachDevice,
      focusDetached,
      toast,
      dismissToast
    }),
    [
      boot,
      settings,
      devices,
      sessions,
      sessionMap,
      focusedId,
      fullscreenId,
      detachedIds,
      view,
      settingsSection,
      theme,
      locale,
      toasts,
      maximized,
      drawerOpen,
      setView,
      openSettings,
      setFocusedId,
      setFullscreenId,
      updateSettings,
      resetAll,
      refreshDevices,
      connectDevice,
      disconnectDevice,
      disconnectAll,
      connectTcp,
      sendControl,
      detachDevice,
      attachDevice,
      focusDetached,
      toast,
      dismissToast
    ]
  )

  // When the last session ends, retire to the device page.
  const previousSessionCount = useRef(0)
  useEffect(() => {
    if (sessions.length === 0 && previousSessionCount.current > 0 && viewRef.current === 'stage') {
      setViewState('home')
      setFocusedId(null)
    }
    previousSessionCount.current = sessions.length
  }, [sessions.length])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext)
  if (!value) throw new Error('useApp must be used inside AppProvider')
  return value
}
