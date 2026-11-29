import { MonitorPlay, PanelLeftClose, PanelLeftOpen, Settings, Smartphone, Sparkles } from 'lucide-react'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'

export function Sidebar(): React.JSX.Element {
  const { settings, view, sessions, openSettings, setView, updateSettings, boot } = useApp()
  const { t } = useI18n()
  const collapsed = settings.ui.sidebarCollapsed

  const items = [
    { key: 'home' as const, label: t('nav.devices'), icon: <Smartphone size={20} />, badge: 0 },
    { key: 'stage' as const, label: t('nav.stage'), icon: <MonitorPlay size={20} />, badge: sessions.length },
    { key: 'settings' as const, label: t('nav.settings'), icon: <Settings size={20} />, badge: 0 }
  ]

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      <nav className="side-nav">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`side-item ${view === item.key ? 'active' : ''}`}
            onClick={() => (item.key === 'settings' ? openSettings() : setView(item.key))}
            title={collapsed ? item.label : undefined}
            data-testid={`nav-${item.key}`}
          >
            <span className="side-icon">{item.icon}</span>
            <span className="side-label">{item.label}</span>
            {item.badge > 0 ? <span className="side-badge">{item.badge}</span> : null}
          </button>
        ))}
      </nav>

      <div className="side-spacer" />

      <button
        type="button"
        className="side-item subtle"
        onClick={() => openSettings('appearance')}
        title={t('settings.appearance.accent')}
        data-testid="nav-appearance"
      >
        <span className="side-icon accent-dot" />
        <span className="side-label">{t('settings.appearance.accent')}</span>
        <Sparkles size={14} className="side-tail" />
      </button>

      <button
        type="button"
        className="side-item subtle"
        onClick={() => void updateSettings({ ui: { sidebarCollapsed: !collapsed } })}
        title={collapsed ? t('nav.expand') : t('nav.collapse')}
        data-testid="sidebar-toggle"
      >
        <span className="side-icon">{collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}</span>
        <span className="side-label">{collapsed ? t('nav.expand') : t('nav.collapse')}</span>
      </button>

      <div className="side-version">{collapsed ? `v${boot.version.split('.').slice(0, 2).join('.')}` : `v${boot.version}`}</div>
    </aside>
  )
}
