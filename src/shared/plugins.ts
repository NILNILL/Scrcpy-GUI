export const PLUGIN_API_VERSION = 1

export interface PluginManifest {
  id: string
  name: string
  version: string
  author: string
  description: string
  entry: string
  apiVersion: number
  /** Monotonic plugin revision used to prefer an updated bundled copy */
  revision: number
}

export interface InstalledPlugin {
  manifest: PluginManifest
  /** Folder name / absolute path is never exposed outside the main process */
  folder: string
  enabled: boolean
}

export interface PluginCode {
  manifest: PluginManifest
  code: string
}
