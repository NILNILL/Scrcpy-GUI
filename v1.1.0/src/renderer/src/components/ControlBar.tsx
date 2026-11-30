import { useState } from 'react'
import {
  ArrowLeft,
  Bell,
  Camera,
  History,
  Home,
  Keyboard,
  Maximize2,
  Monitor,
  MonitorOff,
  PanelBottomClose,
  Power,
  Radio,
  RotateCw,
  SlidersHorizontal,
  Square,
  Type,
  Volume1,
  Volume2
} from 'lucide-react'
import type { SessionInfo } from '@shared/types'
import { ANDROID_KEY } from '@shared/types'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'

interface ControlBarProps {
  session: SessionInfo
  keyboardEnabled: boolean
  recording: boolean
  onToggleKeyboard: () => void
  onOpenText: () => void
  onToggleFullscreen: () => void
  onToggleRecord: () => void
}

export function ControlBar({
  session,
  keyboardEnabled,
  recording,
  onToggleKeyboard,
  onOpenText,
  onToggleFullscreen,
  onToggleRecord
}: ControlBarProps): React.JSX.Element {
  const { settings, sendControl, toast } = useApp()
  const { t } = useI18n()
  const [screenOn, setScreenOn] = useState(true)

  const tapKey = (keycode: number): void => {
    sendControl(session.id, { type: 'key', keycode, action: 'down' })
    setTimeout(() => sendControl(session.id, { type: 'key', keycode, action: 'up' }), 28)
  }

  const tapBack = (): void => {
    sendControl(session.id, { type: 'backOrScreenOn', action: 'down' })
    setTimeout(() => sendControl(session.id, { type: 'backOrScreenOn', action: 'up' }), 28)
  }

  const toggleScreen = (): void => {
    const next = !screenOn
    setScreenOn(next)
    sendControl(session.id, { type: 'setDisplayPower', on: next })
  }

  const takeScreenshot = async (): Promise<void> => {
    const result = await window.api.screenshot(session.id)
    if (result.ok) toast('success', t('toast.screenshot'), result.path)
    else toast('error', t('toast.error'), result.error)
  }

  const stopRecording = (): void => {
    onToggleRecord()
  }

  const groups: { key: string; items: { key: string; icon: React.JSX.Element; label: string; onClick: () => void; active?: boolean }[] }[] = [
    {
      key: 'nav',
      items: [
        { key: 'back', icon: <ArrowLeft size={18} />, label: t('control.back'), onClick: tapBack },
        { key: 'home', icon: <Home size={18} />, label: t('control.home'), onClick: () => tapKey(ANDROID_KEY.HOME) },
        { key: 'recents', icon: <History size={18} />, label: t('control.recents'), onClick: () => tapKey(ANDROID_KEY.APP_SWITCH) }
      ]
    },
    {
      key: 'hardware',
      items: [
        { key: 'volDown', icon: <Volume1 size={18} />, label: t('control.volumeDown'), onClick: () => tapKey(ANDROID_KEY.VOLUME_DOWN) },
        { key: 'volUp', icon: <Volume2 size={18} />, label: t('control.volumeUp'), onClick: () => tapKey(ANDROID_KEY.VOLUME_UP) },
        { key: 'power', icon: <Power size={18} />, label: t('control.power'), onClick: () => tapKey(ANDROID_KEY.POWER) },
        {
          key: 'screen',
          icon: screenOn ? <MonitorOff size={18} /> : <Monitor size={18} />,
          label: screenOn ? t('control.screenOff') : t('control.screenOn'),
          onClick: toggleScreen
        }
      ]
    },
    {
      key: 'system',
      items: [
        { key: 'rotate', icon: <RotateCw size={18} />, label: t('control.rotate'), onClick: () => sendControl(session.id, { type: 'rotate' }) },
        {
          key: 'notifications',
          icon: <Bell size={18} />,
          label: t('control.notifications'),
          onClick: () => sendControl(session.id, { type: 'expandNotifications' })
        },
        {
          key: 'settingsPanel',
          icon: <SlidersHorizontal size={18} />,
          label: t('control.settingsPanel'),
          onClick: () => sendControl(session.id, { type: 'expandSettings' })
        },
        { key: 'collapse', icon: <PanelBottomClose size={18} />, label: t('control.collapse'), onClick: () => sendControl(session.id, { type: 'collapsePanels' }) }
      ]
    },
    {
      key: 'tools',
      items: [
        { key: 'keyboard', icon: <Keyboard size={18} />, label: t('control.keyboard'), onClick: onToggleKeyboard, active: keyboardEnabled },
        { key: 'text', icon: <Type size={18} />, label: t('control.text'), onClick: onOpenText },
        { key: 'screenshot', icon: <Camera size={18} />, label: t('control.screenshot'), onClick: () => void takeScreenshot() },
        {
          key: 'record',
          icon: recording ? <Square size={16} /> : <Radio size={18} />,
          label: recording ? t('control.stopRecord') : t('control.record'),
          onClick: recording ? stopRecording : onToggleRecord,
          active: recording
        },
        { key: 'fullscreen', icon: <Maximize2 size={18} />, label: t('control.fullscreen'), onClick: onToggleFullscreen }
      ]
    }
  ]

  return (
    <div className="control-bar" data-testid="control-bar">
      <div className="control-scroll">
        {groups.map((group, index) => (
          <div key={group.key} className="control-group">
            {index > 0 ? <span className="control-sep" /> : null}
            {group.items.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`control-btn ${item.active ? 'active' : ''}`}
                onClick={item.onClick}
                title={item.label}
                aria-label={item.label}
                data-testid={`control-${item.key}`}
              >
                {item.icon}
                {settings.ui.showControlLabels ? <span className="control-label">{item.label}</span> : null}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
