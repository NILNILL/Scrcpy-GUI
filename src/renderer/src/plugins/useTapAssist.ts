import { useCallback, useMemo } from 'react'
import type { TapAssistData, TapScheme } from '@shared/types'
import { TAP_ASSIST_PLUGIN_ID, cloneTapAssistData, resolveTapScheme } from '@shared/plugins'
import { useApp } from '../state/store'

export function useTapAssist(): {
  enabled: boolean
  data: TapAssistData
  save: (next: TapAssistData) => Promise<void>
  setEnabled: (enabled: boolean) => Promise<void>
  resolve: (deviceKey?: string | null) => TapScheme
  setSchemeForDevice: (deviceKey: string, schemeId: string) => Promise<void>
} {
  const { settings, updateSettings } = useApp()
  const enabled = settings.plugins.enabled.includes(TAP_ASSIST_PLUGIN_ID)
  const data = settings.plugins.tapAssist

  const save = useCallback(
    async (next: TapAssistData) => {
      await updateSettings({ plugins: { tapAssist: next } })
    },
    [updateSettings]
  )

  const setEnabled = useCallback(
    async (nextEnabled: boolean) => {
      const next = nextEnabled
        ? Array.from(new Set([...settings.plugins.enabled, TAP_ASSIST_PLUGIN_ID]))
        : settings.plugins.enabled.filter((id) => id !== TAP_ASSIST_PLUGIN_ID)
      await updateSettings({ plugins: { enabled: next } })
    },
    [settings.plugins.enabled, updateSettings]
  )

  const resolve = useCallback((deviceKey?: string | null) => resolveTapScheme(data, deviceKey), [data])

  const setSchemeForDevice = useCallback(
    async (deviceKey: string, schemeId: string) => {
      if (!data.schemes.some((scheme) => scheme.id === schemeId)) return
      const next = cloneTapAssistData(data)
      next.selectedSchemeId = schemeId
      next.deviceSchemes[deviceKey] = schemeId
      await save(next)
    },
    [data, save]
  )

  return useMemo(
    () => ({ enabled, data, save, setEnabled, resolve, setSchemeForDevice }),
    [data, enabled, resolve, save, setEnabled, setSchemeForDevice]
  )
}
