import { Copy, Minus, Moon, Square, Sun, X } from 'lucide-react'
import { useApp } from '../state/store'
import { Logo } from './ui'
import { useI18n } from '../i18n'

export function TitleBar(): React.JSX.Element {
  const { settings, theme, updateSettings, maximized, boot } = useApp()
  const { t } = useI18n()

  const toggleTheme = (): void => {
    void updateSettings({ themeMode: theme === 'dark' ? 'light' : 'dark' })
  }

  return (
    <header className="titlebar">
      <div className="titlebar-brand">
        <Logo size={26} />
        <div className="titlebar-name">
          <span className="titlebar-title">{t('app.name')}</span>
          <span className="titlebar-version">{t('app.versionLabel', { version: boot.version })}</span>
        </div>
      </div>

      <div className="titlebar-drag" />

      <div className="titlebar-actions">
        <button
          type="button"
          className="titlebar-btn theme-btn"
          onClick={toggleTheme}
          title={theme === 'dark' ? t('settings.appearance.modeLight') : t('settings.appearance.modeDark')}
          aria-label={theme === 'dark' ? t('settings.appearance.modeLight') : t('settings.appearance.modeDark')}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button type="button" className="titlebar-btn" onClick={() => window.api.windowMinimize()} title={t('titleBar.minimize')} aria-label={t('titleBar.minimize')}>
          <Minus size={16} />
        </button>
        <button
          type="button"
          className="titlebar-btn"
          onClick={() => window.api.windowToggleMaximize()}
          title={maximized ? t('titleBar.restore') : t('titleBar.maximize')}
          aria-label={maximized ? t('titleBar.restore') : t('titleBar.maximize')}
        >
          {maximized ? <Copy size={14} /> : <Square size={14} />}
        </button>
        <button
          type="button"
          className="titlebar-btn close"
          onClick={() => window.api.windowClose()}
          title={t('titleBar.close')}
          aria-label={t('titleBar.close')}
        >
          <X size={16} />
        </button>
      </div>
    </header>
  )
}
