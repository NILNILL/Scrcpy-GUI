import { useState } from 'react'
import { Move, Plus, Settings2, Trash2 } from 'lucide-react'
import type { SessionInfo } from '@shared/types'
import { cloneTapAssistData, newPluginId } from '@shared/plugins'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import { useTapAssist } from '../plugins/useTapAssist'
import { Modal } from './ui'

export function TapAssistPanel({
  session,
  open,
  onClose,
  onStartEdit
}: {
  session: SessionInfo
  open: boolean
  onClose: () => void
  onStartEdit: () => void
}): React.JSX.Element {
  const { openSettings } = useApp()
  const { t } = useI18n()
  const { data, save, resolve, setSchemeForDevice } = useTapAssist()
  const [label, setLabel] = useState('W')
  const deviceKey = session.deviceKey || session.serial
  const scheme = resolve(deviceKey)

  const addButton = async (): Promise<void> => {
    if (!scheme) return
    const text = label.trim().slice(0, 8) || 'W'
    const next = cloneTapAssistData(data)
    const target = next.schemes.find((item) => item.id === scheme.id)
    if (!target || target.buttons.length >= 40) return
    target.buttons.push({
      id: newPluginId('tap'),
      label: text,
      x: 0.5,
      y: 0.5
    })
    target.updatedAt = Date.now()
    await save(next)
    setLabel(text === 'W' ? 'W' : text)
  }

  const removeButton = async (buttonId: string): Promise<void> => {
    const next = cloneTapAssistData(data)
    const target = next.schemes.find((item) => item.id === scheme.id)
    if (!target) return
    target.buttons = target.buttons.filter((button) => button.id !== buttonId)
    target.updatedAt = Date.now()
    await save(next)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('plugins.tap.panelTitle')}
      description={t('plugins.tap.panelDesc')}
      wide
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            {t('common.close')}
          </button>
          <button
            type="button"
            className="btn soft"
            onClick={() => {
              onClose()
              openSettings('plugins')
            }}
          >
            <Settings2 size={15} />
            {t('plugins.tap.manage')}
          </button>
          {scheme.buttons.length > 0 ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                onClose()
                onStartEdit()
              }}
            >
              <Move size={15} />
              {t('plugins.tap.adjust')}
            </button>
          ) : null}
        </>
      }
    >
      <div className="tap-panel">
        <div className="tap-panel-row">
          <label className="field-label" htmlFor="tap-scheme">
            {t('plugins.tap.scheme')}
          </label>
          <select
            id="tap-scheme"
            className="input select"
            value={scheme.id}
            onChange={(event) => void setSchemeForDevice(deviceKey, event.target.value)}
          >
            {data.schemes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name === 'Default' ? t('plugins.tap.defaultScheme') : item.name}
              </option>
            ))}
          </select>
          {data.deviceSchemes[deviceKey] ? <span className="tap-panel-memory">{t('plugins.tap.remembered')}</span> : null}
        </div>

        <div className="tap-panel-add">
          <div className="field">
            <span className="field-label">{t('plugins.tap.buttonLabel')}</span>
            <input
              className="input"
              maxLength={8}
              value={label}
              placeholder="W"
              onChange={(event) => setLabel(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void addButton()
              }}
              data-testid="tap-label-input"
            />
          </div>
          <button type="button" className="btn primary" onClick={() => void addButton()} data-testid="tap-add-button">
            <Plus size={15} />
            {t('plugins.tap.addButton')}
          </button>
        </div>

        {scheme.buttons.length === 0 ? (
          <div className="notice compact">
            <Plus size={15} />
            <span>{t('plugins.tap.empty')}</span>
          </div>
        ) : (
          <div className="tap-button-list">
            {scheme.buttons.map((button) => (
              <div className="tap-button-row" key={button.id}>
                <span className="tap-button-key">{button.label}</span>
                <span className="tap-button-pos">
                  {Math.round(button.x * 100)}% · {Math.round(button.y * 100)}%
                </span>
                <button
                  type="button"
                  className="icon-btn ghost small danger-hover"
                  onClick={() => void removeButton(button.id)}
                  title={t('common.delete')}
                  aria-label={t('common.delete')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="field-hint">{t('plugins.tap.panelHint')}</div>
      </div>
    </Modal>
  )
}
