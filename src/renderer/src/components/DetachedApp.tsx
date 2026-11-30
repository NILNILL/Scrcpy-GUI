import { Loader2, Minus, PanelTopClose, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import { DevicePane } from './DevicePane'
import { ToastHost } from './ToastHost'
import { Logo } from './ui'

export function DetachedApp({ id }: { id: string }): React.JSX.Element {
  const { sessionMap, attachDevice } = useApp()
  const { t } = useI18n()
  const session = sessionMap[id]
  const connection = session?.serial.includes(':') ? t('home.wifi') : t('home.usb')
  const lastOrientationRef = useRef('')

  useEffect(() => {
    if (!session || !session.width || !session.height) return
    const orientation = session.width >= session.height ? 'landscape' : 'portrait'
    if (lastOrientationRef.current !== orientation) {
      lastOrientationRef.current = orientation
      void window.api.fitDetachedWindow(session.width, session.height)
    }
  }, [session?.width, session?.height])

  return (
    <div className="detached-root" data-testid="detached-root">
      <header className="titlebar detached-titlebar">
        <div className="titlebar-brand">
          <Logo size={23} />
          <div className="titlebar-name">
            <span className="titlebar-title">{session?.deviceName || t('app.name')}</span>
            {session ? <span className="titlebar-version">{connection}</span> : null}
          </div>
        </div>
        <div className="titlebar-drag" />
        <div className="titlebar-actions">
          <button
            type="button"
            className="titlebar-btn"
            onClick={() => void attachDevice(id)}
            title={t('detach.attach')}
            aria-label={t('detach.attach')}
            data-testid="detached-attach"
          >
            <PanelTopClose size={16} />
          </button>
          <button type="button" className="titlebar-btn" onClick={() => window.api.windowMinimize()} title={t('titleBar.minimize')} aria-label={t('titleBar.minimize')}>
            <Minus size={16} />
          </button>
          <button type="button" className="titlebar-btn close" onClick={() => window.api.windowClose()} title={t('titleBar.close')} aria-label={t('titleBar.close')}>
            <X size={16} />
          </button>
        </div>
      </header>

      <div className="detached-body">
        {session ? (
          <DevicePane session={session} focused onFocus={() => undefined} windowMode />
        ) : (
          <div className="detached-missing">
            <Loader2 size={22} className="spin" />
            <span>{t('detach.sessionMissing')}</span>
            <button type="button" className="btn ghost small" onClick={() => window.api.windowClose()}>
              {t('common.close')}
            </button>
          </div>
        )}
      </div>

      <ToastHost />
    </div>
  )
}
