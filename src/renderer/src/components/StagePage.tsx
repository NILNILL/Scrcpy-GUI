import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, LayoutGrid, MonitorPlay, Plus, Settings, SquareSplitHorizontal, Unplug } from 'lucide-react'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import { DevicePane } from './DevicePane'
import { DetachedCard } from './DetachedCard'
import { HomePage } from './HomePage'
import { EmptyArt, Logo } from './ui'

export function StagePage(): React.JSX.Element {
  const { sessions, focusedId, setFocusedId, setView, disconnectAll, openSettings, drawerOpen, setDrawerOpen, detachedIds } = useApp()
  const { t } = useI18n()
  const [layout, setLayout] = useState<'grid' | 'focus'>('grid')
  const prevCount = useRef(sessions.length)

  useEffect(() => {
    if (sessions.length > prevCount.current) setDrawerOpen(false)
    prevCount.current = sessions.length
  }, [sessions.length, setDrawerOpen])

  useEffect(() => {
    if (!focusedId && sessions.length > 0) setFocusedId(sessions[0].id)
  }, [focusedId, sessions, setFocusedId])

  const focused = sessions.find((session) => session.id === focusedId) ?? sessions[0]
  const visible = layout === 'focus' && focused ? [focused] : sessions
  const focusedLandscape = Boolean(focused && focused.width > focused.height)

  if (sessions.length === 0) {
    return (
      <section className="stage empty" data-testid="stage-root">
        <div className="empty-stage">
          <EmptyArt>
            <MonitorPlay size={40} strokeWidth={1.5} />
          </EmptyArt>
          <h2>{t('stage.emptyTitle')}</h2>
          <p>{t('stage.emptyDesc')}</p>
          <button type="button" className="btn primary" onClick={() => setDrawerOpen(true)}>
            <Plus size={16} />
            {t('stage.addDevice')}
          </button>
        </div>
        <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      </section>
    )
  }

  return (
    <section className="stage" data-testid="stage-root">
      <header className="stage-bar">
        <div className="stage-bar-left">
          <button type="button" className="icon-btn ghost" onClick={() => setView('home')} title={t('stage.backHome')} aria-label={t('stage.backHome')}>
            <ArrowLeft size={18} />
          </button>
          <Logo size={30} />
          <div className="stage-heading">
            <h1>{t('stage.title')}</h1>
            <p>{t('stage.subtitle', { count: sessions.length })}</p>
          </div>
        </div>

        <div className="stage-chips" role="tablist" aria-label={t('stage.title')}>
          {sessions.map((session) => (
            <button
              key={session.id}
              type="button"
              role="tab"
              aria-selected={focused?.id === session.id}
              className={`stage-chip ${focused?.id === session.id ? 'active' : ''}`}
              onClick={() => setFocusedId(session.id)}
              data-testid={`chip-${session.id}`}
              title={session.serial}
            >
              <span className={`live-dot ${session.status}`} />
              <span className="chip-name">{session.deviceName}</span>
              <span className="chip-conn">{session.serial.includes(':') ? t('home.wifi') : t('home.usb')}</span>
              {session.status === 'streaming' ? <span className="chip-fps">{session.fps ?? 0} fps</span> : null}
            </button>
          ))}
        </div>

        <div className="stage-bar-right">
          <button
            type="button"
            className={`icon-btn soft ${layout === 'grid' ? 'active' : ''}`}
            onClick={() => setLayout('grid')}
            title={t('stage.grid')}
            aria-label={t('stage.grid')}
          >
            <LayoutGrid size={17} />
          </button>
          <button
            type="button"
            className={`icon-btn soft ${layout === 'focus' ? 'active' : ''}`}
            onClick={() => setLayout('focus')}
            title={t('stage.single')}
            aria-label={t('stage.single')}
          >
            <SquareSplitHorizontal size={17} />
          </button>
          <button type="button" className="btn soft small" onClick={() => setDrawerOpen(true)} data-testid="stage-add-device">
            <Plus size={15} />
            {t('stage.addDevice')}
          </button>
          <button type="button" className="icon-btn ghost" onClick={() => openSettings()} title={t('nav.settings')} aria-label={t('nav.settings')}>
            <Settings size={17} />
          </button>
          <button type="button" className="icon-btn ghost danger-hover" onClick={() => void disconnectAll()} title={t('stage.disconnectAll')} aria-label={t('stage.disconnectAll')}>
            <Unplug size={17} />
          </button>
        </div>
      </header>

      <div className={`stage-grid ${layout} count-${visible.length} ${focusedLandscape ? 'landscape' : 'portrait'}`} data-testid="stage-grid">
        {visible.map((session) =>
          detachedIds.includes(session.id) ? (
            <DetachedCard key={session.id} session={session} />
          ) : (
            <DevicePane key={session.id} session={session} focused={focused?.id === session.id} onFocus={() => setFocusedId(session.id)} />
          )
        )}
      </div>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </section>
  )
}

function Drawer({ open, onClose }: { open: boolean; onClose: () => void }): React.JSX.Element {
  return (
    <div className={`drawer-layer ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="stage-drawer" data-testid="stage-drawer">
        <HomePage embedded onRequestClose={onClose} />
      </aside>
    </div>
  )
}
