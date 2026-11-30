import { useCallback, useState } from 'react'
import {
  ArrowRight,
  BatteryMedium,
  Check,
  CircleAlert,
  Loader2,
  MonitorSmartphone,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Usb,
  Wifi,
  WifiOff,
  Zap
} from 'lucide-react'
import type { DeviceInfo } from '@shared/types'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import { EmptyArt, Field, Modal, Spinner } from './ui'
import characterUrl from '../assets/character.png'

function statusInfo(device: DeviceInfo, connecting: boolean): { label: string; tone: string; canConnect: boolean } {
  if (connecting) return { label: 'home.connecting', tone: 'pending', canConnect: false }
  if (device.state === 'unauthorized') return { label: 'home.unauthorized', tone: 'warn', canConnect: false }
  if (device.state === 'offline') return { label: 'home.offline', tone: 'muted', canConnect: false }
  if (device.state === 'device') return { label: 'home.ready', tone: 'ok', canConnect: true }
  return { label: 'home.unknownState', tone: 'muted', canConnect: false }
}

export function HomePage({ embedded = false, onRequestClose }: { embedded?: boolean; onRequestClose?: () => void }): React.JSX.Element {
  const { devices, sessions, connectDevice, refreshDevices, boot, connectTcp, openSettings, setView, setFocusedId } = useApp()
  const { t } = useI18n()
  const [busySerial, setBusySerial] = useState<string | null>(null)
  const [wirelessOpen, setWirelessOpen] = useState(false)
  const [wirelessAddress, setWirelessAddress] = useState('')
  const [wirelessBusy, setWirelessBusy] = useState(false)
  const [wirelessError, setWirelessError] = useState('')

  const handleConnect = useCallback(
    async (serial: string) => {
      setBusySerial(serial)
      try {
        await connectDevice(serial)
      } finally {
        setBusySerial(null)
        onRequestClose?.()
      }
    },
    [connectDevice, onRequestClose]
  )

  const handleWireless = useCallback(async () => {
    if (!wirelessAddress.trim()) return
    setWirelessBusy(true)
    setWirelessError('')
    const ok = await connectTcp(wirelessAddress.trim())
    setWirelessBusy(false)
    if (ok) {
      setWirelessOpen(false)
      setWirelessAddress('')
      onRequestClose?.()
    } else {
      setWirelessError(t('wireless.failed'))
    }
  }, [connectTcp, onRequestClose, t, wirelessAddress])

  return (
    <section className={`home ${embedded ? 'embedded' : ''}`} data-testid="home-root">
      {!embedded ? (
        <header className="page-head">
          <div>
            <h1>{t('home.title')}</h1>
            <p>{t('home.subtitle')}</p>
          </div>
          <div className="page-actions">
            <button type="button" className="btn ghost" onClick={() => void refreshDevices()} data-testid="refresh-devices">
              <RefreshCw size={16} />
              <span>{t('common.refresh')}</span>
            </button>
            <button type="button" className="btn soft" onClick={() => setWirelessOpen(true)} data-testid="open-wireless">
              <Wifi size={16} />
              <span>{t('wireless.title')}</span>
            </button>
          </div>
        </header>
      ) : (
        <header className="drawer-head">
          <div>
            <h2>{t('stage.deviceDrawer')}</h2>
            <p>{t('home.subtitle')}</p>
          </div>
          <button type="button" className="icon-btn ghost" onClick={() => setWirelessOpen(true)} title={t('wireless.title')}>
            <Wifi size={18} />
          </button>
        </header>
      )}

      {!embedded ? (
        <div className="hero-card">
          <div className="hero-glow" />
          <div className="hero-copy">
            <div className="hero-badge">
              <Sparkles size={13} />
              <span>{t('home.heroBadge', { version: boot.scrcpyVersion || '5.0.1' })}</span>
            </div>
            <h2>{t('home.heroTitle')}</h2>
            <p>{t('home.heroSubtitle')}</p>
            <div className="hero-actions">
              <button type="button" className="btn primary" onClick={() => setWirelessOpen(true)}>
                <Wifi size={16} />
                <span>{t('home.heroAction')}</span>
                <ArrowRight size={15} />
              </button>
              <span className="hero-hint">
                <Usb size={14} />
                {t('home.refreshHint')}
              </span>
            </div>
          </div>
          <div className="hero-art">
            <div className="hero-ring" />
            <img src={characterUrl} alt="" />
          </div>
        </div>
      ) : null}

      {boot.scrcpyVersion === null ? (
        <div className="notice warn">
          <CircleAlert size={18} />
          <div>
            <div className="notice-title">{t('home.missingTitle')}</div>
            <div className="notice-desc">{t('home.missingDesc')}</div>
          </div>
          <button type="button" className="btn small ghost" onClick={() => openSettings('paths')}>
            {t('settings.nav.paths')}
          </button>
        </div>
      ) : null}

      <div className="section-head">
        <h2>{t('home.discovered')}</h2>
        <span className="count-chip">{t('home.deviceCount', { count: devices.length })}</span>
      </div>

      {devices.length === 0 ? (
        <div className="empty-state" data-testid="home-empty">
          <EmptyArt>
            <Smartphone size={38} strokeWidth={1.6} />
          </EmptyArt>
          <h3>{t('home.emptyTitle')}</h3>
          <p>{t('home.emptyDesc')}</p>
          <span className="empty-tip">
            <Zap size={14} />
            {t('home.emptyHint')}
          </span>
          <button type="button" className="btn soft" onClick={() => void refreshDevices()}>
            <RefreshCw size={15} />
            {t('common.refresh')}
          </button>
        </div>
      ) : (
        <div className="device-list" data-testid="device-list">
          {devices.map((device) => {
            const connecting = busySerial === device.serial
            const status = statusInfo(device, connecting)
            const streaming = sessions.some((s) => s.serial === device.serial && s.status === 'streaming')
            return (
              <article key={device.serial} className={`device-card tone-${status.tone}`} data-testid={`device-${device.serial}`}>
                <div className="device-avatar">
                  <Smartphone size={24} strokeWidth={1.7} />
                  <span className={`status-dot ${status.tone}`} />
                </div>
                <div className="device-main">
                  <div className="device-title-row">
                    <h3>{device.model || device.serial}</h3>
                    <span className={`status-pill ${status.tone}`}>
                      {streaming ? <Check size={12} /> : status.tone === 'warn' ? <ShieldAlert size={12} /> : null}
                      {streaming ? t('home.connected') : t(status.label as never)}
                    </span>
                  </div>
                  <div className="device-metas">
                    {device.androidVersion ? <span className="meta-chip">Android {device.androidVersion}</span> : null}
                    {device.resolution ? <span className="meta-chip">{device.resolution.width} × {device.resolution.height}</span> : null}
                    {device.battery !== undefined ? (
                      <span className="meta-chip">
                        <BatteryMedium size={13} />
                        {device.battery}%
                      </span>
                    ) : null}
                    <span className="meta-chip subtle">
                      {device.connection === 'usb' ? <Usb size={13} /> : <Wifi size={13} />}
                      {device.connection === 'usb' ? t('home.usb') : t('home.wifi')}
                    </span>
                  </div>
                  <div className="device-serial">{device.serial}</div>
                  {device.state === 'unauthorized' ? <div className="device-warn">{t('home.unauthorizedDesc')}</div> : null}
                  {device.state === 'offline' ? <div className="device-warn">{t('home.offlineDesc')}</div> : null}
                </div>
                <div className="device-actions">
                  {streaming ? (
                    <button
                      type="button"
                      className="btn soft"
                      onClick={() => {
                        const active = sessions.find((s) => s.serial === device.serial)
                        if (active) {
                          setFocusedId(active.id)
                          setView('stage')
                          onRequestClose?.()
                        }
                      }}
                    >
                      <MonitorSmartphone size={16} />
                      {t('home.openStage')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!status.canConnect}
                      onClick={() => void handleConnect(device.serial)}
                      data-testid={`connect-${device.serial}`}
                    >
                      {connecting ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
                      {connecting ? t('home.connecting') : t('home.startMirror')}
                    </button>
                  )}
                  {device.state === 'unauthorized' || device.state === 'offline' ? (
                    <button type="button" className="btn ghost small" onClick={() => void refreshDevices()}>
                      <RefreshCw size={14} />
                      {t('common.refresh')}
                    </button>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {!embedded ? (
        <div className="home-lower">
          <div className="steps-card">
            <div className="section-head tight">
              <h2>{t('home.stepsTitle')}</h2>
            </div>
            <div className="steps">
              {[1, 2, 3].map((step) => (
                <div key={step} className="step">
                  <span className="step-num">{step}</span>
                  <div>
                    <div className="step-title">{t(`home.step${step}Title` as never)}</div>
                    <div className="step-desc">{t(`home.step${step}Desc` as never)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="tip-card">
            <div className="tip-icon">
              <Sparkles size={18} />
            </div>
            <div>
              <div className="tip-title">{t('home.tipTitle')}</div>
              <div className="tip-desc">{t('home.tipDesc')}</div>
            </div>
            <WifiOff size={18} className="tip-tail" />
          </div>
        </div>
      ) : null}

      <Modal
        open={wirelessOpen}
        onClose={() => setWirelessOpen(false)}
        title={t('wireless.title')}
        description={t('wireless.desc')}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setWirelessOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn primary" onClick={() => void handleWireless()} disabled={wirelessBusy || !wirelessAddress.trim()}>
              {wirelessBusy ? <Spinner size={16} /> : <Wifi size={16} />}
              {t('wireless.connect')}
            </button>
          </>
        }
      >
        <Field label={t('wireless.address')} hint={t('wireless.hint')}>
          <input
            className="input"
            value={wirelessAddress}
            placeholder={t('wireless.placeholder')}
            onChange={(event) => setWirelessAddress(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleWireless()
            }}
            data-testid="wireless-input"
          />
        </Field>
        {wirelessError ? <div className="notice error compact">{wirelessError}</div> : null}
      </Modal>
    </section>
  )
}
