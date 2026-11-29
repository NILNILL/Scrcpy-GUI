import { useMemo } from 'react'
import { FolderOpen, Loader2, Puzzle, RefreshCw, ShieldAlert } from 'lucide-react'
import type { InstalledPlugin } from '@shared/plugins'
import { useI18n } from '../i18n'
import { usePluginHost } from '../plugins/PluginHost'
import { PluginSettingsMount } from '../plugins/PluginSurfaces'
import { Toggle } from './ui'

export function PluginsSettings(): React.JSX.Element {
  const { t } = useI18n()
  const { plugins, loaded, loading, errors, folder, refresh, setEnabled, openFolder } = usePluginHost()
  const loadedById = useMemo(() => new Map(loaded.map((plugin) => [plugin.manifest.id, plugin])), [loaded])

  return (
    <div className="settings-panel" data-testid="plugins-settings">
      <div className="panel-head">
        <h2>{t('plugins.title')}</h2>
        <p>{t('plugins.subtitle')}</p>
      </div>

      <div className="card plugin-folder-card">
        <div className="plugin-folder-copy">
          <div className="card-title">
            <FolderOpen size={16} />
            {t('plugins.folder')}
          </div>
          <div className="plugin-folder-path">{folder}</div>
          <div className="card-desc">{t('plugins.folderHint')}</div>
        </div>
        <div className="button-row">
          <button type="button" className="btn soft small" onClick={() => void openFolder()}>
            <FolderOpen size={14} />
            {t('plugins.openFolder')}
          </button>
          <button type="button" className="btn ghost small" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            {t('plugins.rescan')}
          </button>
        </div>
      </div>

      {plugins.length === 0 ? (
        <div className="card plugin-empty">
          <div className="plugin-empty-art">
            {loading ? <Loader2 size={30} className="spin" /> : <Puzzle size={30} strokeWidth={1.5} />}
          </div>
          <h3>{loading ? t('plugins.loading') : t('plugins.empty')}</h3>
          {!loading ? <p>{t('plugins.emptyHint')}</p> : null}
          {!loading ? (
            <button type="button" className="btn primary small" onClick={() => void openFolder()}>
              <FolderOpen size={14} />
              {t('plugins.openFolder')}
            </button>
          ) : null}
        </div>
      ) : (
        plugins.map((plugin) => {
          const loadedPlugin = loadedById.get(plugin.manifest.id)
          return (
            <div className="plugin-entry" key={plugin.manifest.id}>
              <PluginCard
                plugin={plugin}
                loaded={Boolean(loadedPlugin)}
                error={errors[plugin.manifest.id]}
                onToggle={(next) => void setEnabled(plugin.manifest.id, next)}
              />
              {plugin.enabled && loadedPlugin ? <PluginSettingsMount plugin={loadedPlugin} /> : null}
            </div>
          )
        })
      )}

      <div className="notice compact plugin-security">
        <ShieldAlert size={15} />
        <span>{t('plugins.security')}</span>
      </div>
      <div className="plugin-footnote">
        <span>{t('plugins.footnote')}</span>
      </div>
    </div>
  )
}

function PluginCard({
  plugin,
  loaded,
  error,
  onToggle
}: {
  plugin: InstalledPlugin
  loaded: boolean
  error?: string
  onToggle: (enabled: boolean) => void
}): React.JSX.Element {
  const { t } = useI18n()
  return (
    <div className={`plugin-card ${plugin.enabled ? 'enabled' : ''}`}>
      <div className="plugin-icon">
        <Puzzle size={24} />
      </div>
      <div className="plugin-copy">
        <div className="plugin-title">
          <h3>{plugin.manifest.name}</h3>
          <span className="plugin-version">v{plugin.manifest.version}</span>
        </div>
        <p>{plugin.manifest.description || t('plugins.noDescription')}</p>
        <div className="plugin-meta">
          <span>{t('plugins.author')}: {plugin.manifest.author}</span>
          <span className={`plugin-state ${plugin.enabled ? 'on' : ''}`}>
            {plugin.enabled ? (loaded ? t('plugins.enabled') : t('plugins.loading')) : t('plugins.disabled')}
          </span>
        </div>
        {error ? <div className="plugin-error">{error}</div> : null}
      </div>
      <div className="plugin-switch">
        <Toggle checked={plugin.enabled} onChange={onToggle} />
      </div>
    </div>
  )
}
