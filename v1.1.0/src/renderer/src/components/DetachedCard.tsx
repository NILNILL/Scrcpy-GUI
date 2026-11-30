import { MonitorUp, PanelTopClose, Unplug } from 'lucide-react'
import type { SessionInfo } from '@shared/types'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'

export function DetachedCard({ session }: { session: SessionInfo }): React.JSX.Element {
  const { focusDetached, attachDevice, disconnectDevice } = useApp()
  const { t } = useI18n()
  const connection = session.serial.includes(':') ? t('home.wifi') : t('home.usb')

  return (
    <div className="device-pane detached-pane" data-testid={`detached-${session.id}`}>
      <div className="detached-card">
        <div className="detached-art">
          <MonitorUp size={40} strokeWidth={1.5} />
        </div>
        <div className="detached-copy">
          <span className="detached-badge">
            <span className={`live-dot ${session.status}`} />
            {t('detach.detached')}
          </span>
          <h3>{session.deviceName || session.serial}</h3>
          <p>{t('detach.openElsewhere')}</p>
          <div className="detached-metas">
            <span>{connection}</span>
            {session.width > 0 ? <span>{session.width} × {session.height}</span> : null}
            {session.status === 'streaming' ? <span>{session.fps ?? 0} FPS</span> : null}
          </div>
          <div className="detached-actions">
            <button type="button" className="btn primary" onClick={() => void focusDetached(session.id)}>
              <MonitorUp size={15} />
              {t('detach.showWindow')}
            </button>
            <button type="button" className="btn soft" onClick={() => void attachDevice(session.id)}>
              <PanelTopClose size={15} />
              {t('detach.attach')}
            </button>
            <button type="button" className="btn ghost" onClick={() => void disconnectDevice(session.id)}>
              <Unplug size={15} />
              {t('control.disconnect')}
            </button>
          </div>
          <div className="detached-hint">{t('detach.windowHint')}</div>
        </div>
      </div>
    </div>
  )
}
