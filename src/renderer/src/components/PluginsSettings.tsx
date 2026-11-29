import { useMemo, useState } from 'react'
import { Copy, Puzzle, Plus, Smartphone, Trash2 } from 'lucide-react'
import { cloneTapAssistData, PLUGIN_REGISTRY, TAP_ASSIST_PLUGIN_ID, newPluginId } from '@shared/plugins'
import type { TapScheme } from '@shared/types'
import { useApp } from '../state/store'
import { useI18n, type TranslationKey } from '../i18n'
import { useTapAssist } from '../plugins/useTapAssist'
import { Toggle } from './ui'

export function PluginsSettings(): React.JSX.Element {
  const { updateSettings } = useApp()
  const { t, locale } = useI18n()
  const { enabled, data, save, setEnabled, setSchemeForDevice } = useTapAssist()
  const [buttonLabel, setButtonLabel] = useState('W')

  const selected = useMemo(() => {
    return data.schemes.find((scheme) => scheme.id === data.selectedSchemeId) || data.schemes[0]
  }, [data])

  const schemeName = (scheme: TapScheme): string => (scheme.name === 'Default' ? t('plugins.tap.defaultScheme') : scheme.name)

  const addScheme = async (): Promise<void> => {
    const next = cloneTapAssistData(data)
    const id = `scheme-${Date.now().toString(36)}`
    next.schemes.push({
      id,
      name: t('plugins.tap.newSchemeName', { number: next.schemes.length + 1 }),
      buttons: [],
      updatedAt: Date.now()
    })
    next.selectedSchemeId = id
    await save(next)
  }

  const duplicateScheme = async (): Promise<void> => {
    const next = cloneTapAssistData(data)
    const source = next.schemes.find((scheme) => scheme.id === selected.id)
    if (!source) return
    const id = `scheme-${Date.now().toString(36)}`
    next.schemes.push({
      id,
      name: `${schemeName(source)} 2`,
      buttons: source.buttons.map((button) => ({ ...button, id: newPluginId('tap') })),
      updatedAt: Date.now()
    })
    next.selectedSchemeId = id
    await save(next)
  }

  const deleteScheme = async (): Promise<void> => {
    if (data.schemes.length <= 1) return
    const next = cloneTapAssistData(data)
    next.schemes = next.schemes.filter((scheme) => scheme.id !== selected.id)
    for (const [key, schemeId] of Object.entries(next.deviceSchemes)) {
      if (schemeId === selected.id) delete next.deviceSchemes[key]
    }
    next.selectedSchemeId = next.schemes[0].id
    await save(next)
  }

  const renameScheme = async (name: string): Promise<void> => {
    const value = name.trim().slice(0, 40)
    if (!value) return
    const next = cloneTapAssistData(data)
    const target = next.schemes.find((scheme) => scheme.id === selected.id)
    if (!target) return
    target.name = value
    target.updatedAt = Date.now()
    await save(next)
  }

  const addButton = async (): Promise<void> => {
    const next = cloneTapAssistData(data)
    const target = next.schemes.find((scheme) => scheme.id === selected.id)
    if (!target || target.buttons.length >= 40) return
    target.buttons.push({
      id: newPluginId('tap'),
      label: buttonLabel.trim().slice(0, 8) || 'W',
      x: 0.5,
      y: 0.5
    })
    target.updatedAt = Date.now()
    await save(next)
  }

  const renameButton = async (buttonId: string, label: string): Promise<void> => {
    const value = label.trim().slice(0, 8)
    if (!value) return
    const next = cloneTapAssistData(data)
    const target = next.schemes.find((scheme) => scheme.id === selected.id)
    const button = target?.buttons.find((item) => item.id === buttonId)
    if (!target || !button) return
    button.label = value
    target.updatedAt = Date.now()
    await save(next)
  }

  const removeButton = async (buttonId: string): Promise<void> => {
    const next = cloneTapAssistData(data)
    const target = next.schemes.find((scheme) => scheme.id === selected.id)
    if (!target) return
    target.buttons = target.buttons.filter((button) => button.id !== buttonId)
    target.updatedAt = Date.now()
    await save(next)
  }

  const forgetDevice = async (deviceKey: string): Promise<void> => {
    const next = cloneTapAssistData(data)
    delete next.knownDevices[deviceKey]
    delete next.deviceSchemes[deviceKey]
    await save(next)
  }

  const knownDevices = useMemo(
    () => Object.entries(data.knownDevices).sort((a, b) => b[1].lastSeen - a[1].lastSeen),
    [data.knownDevices]
  )

  return (
    <div className="settings-panel" data-testid="plugins-settings">
      <div className="panel-head">
        <h2>{t('plugins.title')}</h2>
        <p>{t('plugins.subtitle')}</p>
      </div>

      {PLUGIN_REGISTRY.map((plugin) => (
        <div key={plugin.id} className={`plugin-card ${enabled ? 'enabled' : ''}`}>
          <div className="plugin-icon">
            <Puzzle size={24} />
          </div>
          <div className="plugin-copy">
            <div className="plugin-title">
              <h3>{t(plugin.nameKey as TranslationKey)}</h3>
              <span className="plugin-version">v{plugin.version}</span>
            </div>
            <p>{t(plugin.descriptionKey as TranslationKey)}</p>
            <div className="plugin-meta">
              <span>{t('plugins.author')}: {plugin.author}</span>
              <span className={`plugin-state ${enabled ? 'on' : ''}`}>{enabled ? t('plugins.enabled') : t('plugins.disabled')}</span>
            </div>
          </div>
          <div className="plugin-switch">
            <Toggle
              checked={enabled}
              onChange={(next) => {
                if (plugin.id === TAP_ASSIST_PLUGIN_ID) void setEnabled(next)
              }}
            />
          </div>
        </div>
      ))}

      {enabled ? (
        <>
          <div className="card">
            <div className="plugin-section-head">
              <div>
                <div className="card-title">{t('plugins.tap.schemes')}</div>
                <div className="card-desc">{t('plugins.tap.schemesDesc')}</div>
              </div>
              <button type="button" className="btn soft small" onClick={() => void addScheme()}>
                <Plus size={14} />
                {t('plugins.tap.addScheme')}
              </button>
            </div>

            <div className="scheme-toolbar">
              <select
                className="input select"
                value={selected.id}
                onChange={(event) => {
                  const next = cloneTapAssistData(data)
                  next.selectedSchemeId = event.target.value
                  void save(next)
                }}
              >
                {data.schemes.map((scheme) => (
                  <option key={scheme.id} value={scheme.id}>
                    {schemeName(scheme)}
                  </option>
                ))}
              </select>
              <input
                key={`${selected.id}-name`}
                className="input"
                defaultValue={schemeName(selected)}
                onBlur={(event) => void renameScheme(event.target.value)}
                aria-label={t('plugins.tap.renameScheme')}
              />
              <button type="button" className="icon-btn ghost" onClick={() => void duplicateScheme()} title={t('plugins.tap.duplicate')} aria-label={t('plugins.tap.duplicate')}>
                <Copy size={15} />
              </button>
              <button
                type="button"
                className="icon-btn ghost danger-hover"
                onClick={() => void deleteScheme()}
                disabled={data.schemes.length <= 1}
                title={t('plugins.tap.deleteScheme')}
                aria-label={t('plugins.tap.deleteScheme')}
              >
                <Trash2 size={15} />
              </button>
            </div>

            <div className="divider" />

            <div className="card-title">{t('plugins.tap.buttons')}</div>
            <div className="plugin-add-row">
              <input
                className="input"
                maxLength={8}
                value={buttonLabel}
                onChange={(event) => setButtonLabel(event.target.value)}
                placeholder="W"
                aria-label={t('plugins.tap.buttonLabel')}
              />
              <button type="button" className="btn primary small" onClick={() => void addButton()}>
                <Plus size={14} />
                {t('plugins.tap.addButton')}
              </button>
            </div>

            {selected.buttons.length === 0 ? (
              <div className="notice compact">
                <Plus size={15} />
                <span>{t('plugins.tap.noButtons')}</span>
              </div>
            ) : (
              <div className="tap-button-list plugin-button-list">
                {selected.buttons.map((button) => (
                  <div className="tap-button-row" key={button.id}>
                    <span className="tap-button-key">{button.label}</span>
                    <input
                      key={`${button.id}-${button.label}`}
                      className="input plugin-label-input"
                      defaultValue={button.label}
                      maxLength={8}
                      onBlur={(event) => void renameButton(button.id, event.target.value)}
                      aria-label={t('plugins.tap.buttonLabel')}
                    />
                    <span className="tap-button-pos">
                      {Math.round(button.x * 100)}% · {Math.round(button.y * 100)}%
                    </span>
                    <button type="button" className="icon-btn ghost small danger-hover" onClick={() => void removeButton(button.id)} title={t('common.delete')} aria-label={t('common.delete')}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="field-hint">{t('plugins.tap.positionHint')}</div>
          </div>

          <div className="card">
            <div className="plugin-section-head">
              <div>
                <div className="card-title">
                  <Smartphone size={16} />
                  {t('plugins.tap.devices')}
                </div>
                <div className="card-desc">{t('plugins.tap.devicesDesc')}</div>
              </div>
            </div>

            {knownDevices.length === 0 ? (
              <div className="notice compact">
                <Smartphone size={15} />
                <span>{t('plugins.tap.noDevices')}</span>
              </div>
            ) : (
              <div className="device-scheme-list">
                {knownDevices.map(([key, device]) => (
                  <div className="device-scheme-row" key={key}>
                    <div className="device-scheme-copy">
                      <strong>{device.name}</strong>
                      <span>
                        {t('plugins.tap.lastSeen')}: {new Date(device.lastSeen).toLocaleString(locale)}
                      </span>
                    </div>
                    <select
                      className="input select device-scheme-select"
                      value={data.deviceSchemes[key] || data.selectedSchemeId}
                      onChange={(event) => void setSchemeForDevice(key, event.target.value)}
                      aria-label={t('plugins.tap.scheme')}
                    >
                      {data.schemes.map((scheme) => (
                        <option key={scheme.id} value={scheme.id}>
                          {schemeName(scheme)}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="btn ghost small" onClick={() => void forgetDevice(key)}>
                      {t('plugins.tap.forget')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="notice compact">
            <Puzzle size={15} />
            <span>{t('plugins.tap.noPerformance')}</span>
          </div>
        </>
      ) : (
        <div className="notice compact">
          <Puzzle size={15} />
          <span>{t('plugins.tap.enableHint')}</span>
        </div>
      )}

      <div className="plugin-footnote">
        <span>{t('plugins.footnote')}</span>
        <button type="button" className="btn ghost small" onClick={() => void updateSettings({ plugins: { enabled: [] } })}>
          {t('plugins.disableAll')}
        </button>
      </div>
    </div>
  )
}
