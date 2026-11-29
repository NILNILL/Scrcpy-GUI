import { useEffect, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import type { Bootstrap } from '@shared/types'
import { I18nProvider } from './i18n'
import { AppProvider, useApp } from './state/store'
import { PluginProvider } from './plugins/PluginHost'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { HomePage } from './components/HomePage'
import { StagePage } from './components/StagePage'
import { SettingsPage } from './components/SettingsPage'
import { ToastHost } from './components/ToastHost'
import { DetachedApp } from './components/DetachedApp'
import { Logo } from './components/ui'

function Shell(): React.JSX.Element {
  const { view } = useApp()
  return (
    <div className="app" data-testid="app-shell">
      <TitleBar />
      <div className="app-body">
        <Sidebar />
        <main className={`main view-${view}`}>
          {view === 'home' ? <HomePage /> : null}
          {view === 'stage' ? <StagePage /> : null}
          {view === 'settings' ? <SettingsPage /> : null}
        </main>
      </div>
      <ToastHost />
    </div>
  )
}

function Splash({ error }: { error: string | null }): React.JSX.Element {
  return (
    <div className="splash">
      <div className="splash-orb" />
      <Logo size={92} />
      <h1>Scrcpy-GUI</h1>
      {error ? (
        <div className="splash-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : (
        <div className="splash-loading">
          <Loader2 size={18} className="spin" />
          <span>1.0.0</span>
        </div>
      )}
    </div>
  )
}

export default function App(): React.JSX.Element {
  const [boot, setBoot] = useState<Bootstrap | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!window.api) {
      setError('The application bridge failed to load. Reinstall Scrcpy-GUI or check the preload script.')
      return
    }
    window.api
      .bootstrap()
      .then((value) => {
        if (!cancelled) setBoot(value)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (!boot) return <Splash error={error} />

  return (
    <I18nProvider locale={boot.resolvedLocale}>
      <AppProvider boot={boot}>
        <PluginProvider>
          <AppRouter />
        </PluginProvider>
      </AppProvider>
    </I18nProvider>
  )
}

function AppRouter(): React.JSX.Element {
  const detachedId = new URLSearchParams(window.location.search).get('detached')
  return detachedId ? <DetachedApp id={detachedId} /> : <Shell />
}
