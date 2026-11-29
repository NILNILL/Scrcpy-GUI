import type { TapAssistData, TapScheme } from './types'

export const TAP_ASSIST_PLUGIN_ID = 'tap-assist'

export interface PluginDefinition {
  id: string
  nameKey: string
  descriptionKey: string
  version: string
  author: string
}

export const PLUGIN_REGISTRY: PluginDefinition[] = [
  {
    id: TAP_ASSIST_PLUGIN_ID,
    nameKey: 'plugins.tap.name',
    descriptionKey: 'plugins.tap.description',
    version: '1.0.0',
    author: 'NIL'
  }
]

export function createDefaultTapAssistData(): TapAssistData {
  return {
    schemes: [
      {
        id: 'default',
        name: 'Default',
        buttons: [],
        updatedAt: 0
      }
    ],
    selectedSchemeId: 'default',
    deviceSchemes: {},
    knownDevices: {}
  }
}

export function resolveTapScheme(data: TapAssistData, deviceKey?: string | null): TapScheme {
  const mapped = deviceKey ? data.deviceSchemes[deviceKey] : undefined
  return (
    data.schemes.find((scheme) => scheme.id === mapped) ||
    data.schemes.find((scheme) => scheme.id === data.selectedSchemeId) ||
    data.schemes[0]
  )
}

export function cloneTapAssistData(data: TapAssistData): TapAssistData {
  return JSON.parse(JSON.stringify(data)) as TapAssistData
}

export function newPluginId(prefix = 'id'): string {
  const cryptoApi = globalThis.crypto as { randomUUID?: () => string } | undefined
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
