import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { InstalledPlugin, PluginManifest } from '@shared/plugins'
import { useApp } from '../state/store'
import type { DeviceMount, LoadedPlugin, PluginHostValue, PluginModuleApi, SettingsMount } from './types'

const PluginHostContext = createContext<PluginHostValue | null>(null)

function dispatchDataEvent(pluginId: string): void {
  window.dispatchEvent(new CustomEvent('scrcpy-gui:plugin-data', { detail: { id: pluginId } }))
}

export function PluginProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const { boot, settings, updateSettings, toast } = useApp()
  const [plugins, setPlugins] = useState<InstalledPlugin[]>([])
  const [loaded, setLoaded] = useState<LoadedPlugin[]>([])
  const [loading, setLoading] = useState(true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const loadedRef = useRef(new Map<string, LoadedPlugin>())
  const toastRef = useRef(toast)
  toastRef.current = toast
  const folder = boot.paths.pluginsDir

  const getData = useCallback((pluginId: string): unknown => {
    const data = settingsRef.current.plugins.data
    return data && typeof data === 'object' ? data[pluginId] ?? null : null
  }, [])

  const saveData = useCallback(
    async (pluginId: string, data: unknown): Promise<void> => {
      const current = settingsRef.current.plugins.data
      const nextData = { ...(current && typeof current === 'object' ? current : {}), [pluginId]: data }
      await updateSettings({ plugins: { data: nextData } })
      dispatchDataEvent(pluginId)
    },
    [updateSettings]
  )

  const activatePlugin = useCallback(async (manifest: PluginManifest): Promise<LoadedPlugin> => {
    const { code } = await window.api.loadPlugin(manifest.id)
    const deviceMounts: DeviceMount[] = []
    const settingsMounts: SettingsMount[] = []
    const api: PluginModuleApi = {
      manifest,
      addStyle: (css: string) => {
        for (const style of document.querySelectorAll<HTMLStyleElement>(`style[data-plugin-style="${CSS.escape(manifest.id)}"]`)) {
          style.remove()
        }
        const style = document.createElement('style')
        style.dataset.pluginStyle = manifest.id
        style.textContent = css
        document.head.appendChild(style)
      },
      registerDeviceOverlay: (mount) => deviceMounts.push(mount),
      registerSettings: (mount) => settingsMounts.push(mount)
    }
    const module = { exports: {} as Record<string, unknown> }
    // Local plugin code is deliberately evaluated in the renderer sandbox.
    // Only install plugins from sources you trust.
    const factory = new Function('module', 'exports', 'api', code)
    factory(module, module.exports, api)
    const plugin = (module.exports.default ?? module.exports) as { activate?: (api: PluginModuleApi) => void | Promise<void> }
    if (!plugin || typeof plugin.activate !== 'function') {
      throw new Error('Plugin does not export activate(api)')
    }
    await plugin.activate(api)
    return { manifest, deviceMounts, settingsMounts }
  }, [])

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    const nextErrors: Record<string, string> = {}
    try {
      const installed = await window.api.scanPlugins()
      const next = new Map<string, LoadedPlugin>()
      for (const item of installed) {
        if (!item.enabled) continue
        const existing = loadedRef.current.get(item.manifest.id)
        if (existing && existing.manifest.version === item.manifest.version) {
          next.set(item.manifest.id, existing)
          continue
        }
        try {
          next.set(item.manifest.id, await activatePlugin(item.manifest))
        } catch (error) {
          nextErrors[item.manifest.id] = error instanceof Error ? error.message : String(error)
          toastRef.current('error', `Plugin: ${item.manifest.name}`, nextErrors[item.manifest.id])
        }
      }
      for (const [id] of loadedRef.current) {
        if (!next.has(id)) {
          for (const style of document.querySelectorAll<HTMLStyleElement>(`style[data-plugin-style="${CSS.escape(id)}"]`)) {
            style.remove()
          }
        }
      }
      loadedRef.current = next
      setLoaded([...next.values()])
      setPlugins(installed)
      setErrors(nextErrors)
    } catch (error) {
      toastRef.current('error', 'Plugin scan failed', error instanceof Error ? error.message : String(error))
      setPlugins([])
    } finally {
      setLoading(false)
    }
  }, [activatePlugin])

  const setEnabled = useCallback(
    async (id: string, enabled: boolean): Promise<void> => {
      const current = settingsRef.current.plugins.enabled
      const next = enabled ? Array.from(new Set([...current, id])) : current.filter((value) => value !== id)
      await updateSettings({ plugins: { enabled: next } })
      await refresh()
    },
    [refresh, updateSettings]
  )

  const openFolder = useCallback(async (): Promise<void> => {
    await window.api.openPluginFolder()
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo<PluginHostValue>(
    () => ({ plugins, loaded, loading, errors, folder, refresh, setEnabled, openFolder, getData, saveData }),
    [plugins, loaded, loading, errors, folder, refresh, setEnabled, openFolder, getData, saveData]
  )

  return <PluginHostContext.Provider value={value}>{children}</PluginHostContext.Provider>
}

export function usePluginHost(): PluginHostValue {
  const value = useContext(PluginHostContext)
  if (!value) throw new Error('usePluginHost must be used inside PluginProvider')
  return value
}
