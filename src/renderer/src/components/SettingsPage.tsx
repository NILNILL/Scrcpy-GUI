import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  Check,
  ExternalLink,
  FolderOpen,
  FolderSearch,
  GitBranch,
  Info,
  Languages,
  Monitor,
  Moon,
  Palette,
  Plug,
  Puzzle,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Terminal
} from 'lucide-react'
import type { AccentId, LanguageSetting, ThemeMode } from '@shared/types'
import { APP_AUTHOR, APP_HOMEPAGE } from '@shared/types'
import { useApp } from '../state/store'
import { LANGUAGE_OPTIONS, useI18n, type TranslationKey } from '../i18n'
import { CliConsole } from './CliConsole'
import { PluginsSettings } from './PluginsSettings'
import { Field, Logo, Modal, Segmented, SwitchRow } from './ui'

const ACCENTS: { id: AccentId; color: string; soft: string; labelKey: TranslationKey }[] = [
  { id: 'ocean', color: '#4C8DFF', soft: '#7AB3FF', labelKey: 'settings.appearance.ocean' },
  { id: 'claude', color: '#D97757', soft: '#E9A184', labelKey: 'settings.appearance.claude' },
  { id: 'sakura', color: '#F48FB1', soft: '#FFC2D6', labelKey: 'settings.appearance.sakura' },
  { id: 'mint', color: '#3FBF9C', soft: '#8FE3CA', labelKey: 'settings.appearance.mint' },
  { id: 'lavender', color: '#9B8CFF', soft: '#C4BAFF', labelKey: 'settings.appearance.lavender' }
]

const SECTIONS = [
  { id: 'general' as const, labelKey: 'settings.nav.general' as const, icon: <SlidersHorizontal size={17} /> },
  { id: 'appearance' as const, labelKey: 'settings.nav.appearance' as const, icon: <Palette size={17} /> },
  { id: 'mirror' as const, labelKey: 'settings.nav.mirror' as const, icon: <Smartphone size={17} /> },
  { id: 'connection' as const, labelKey: 'settings.nav.connection' as const, icon: <Plug size={17} /> },
  { id: 'paths' as const, labelKey: 'settings.nav.paths' as const, icon: <FolderOpen size={17} /> },
  { id: 'plugins' as const, labelKey: 'settings.nav.plugins' as const, icon: <Puzzle size={17} /> },
  { id: 'cli' as const, labelKey: 'settings.nav.cli' as const, icon: <Terminal size={17} /> },
  { id: 'about' as const, labelKey: 'settings.nav.about' as const, icon: <Info size={17} /> }
]

export function SettingsPage(): React.JSX.Element {
  const { settings, settingsSection, setSettingsSection, updateSettings, resetAll, boot, toast } = useApp()
  const { t } = useI18n()
  const [pendingLanguage, setPendingLanguage] = useState<LanguageSetting | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [pathDraft, setPathDraft] = useState({ scrcpyDir: settings.paths.scrcpyDir, adb: settings.paths.adb })

  useEffect(() => {
    setPathDraft({ scrcpyDir: settings.paths.scrcpyDir, adb: settings.paths.adb })
  }, [settings.paths.scrcpyDir, settings.paths.adb])

  const currentSection = useMemo(() => SECTIONS.find((section) => section.id === settingsSection) ?? SECTIONS[0], [settingsSection])

  const requestLanguage = (language: LanguageSetting): void => {
    if (language === settings.language) return
    setPendingLanguage(language)
  }

  const confirmLanguage = async (): Promise<void> => {
    if (!pendingLanguage) return
    const saved = await updateSettings({ language: pendingLanguage })
    if (saved) {
      toast('info', t('toast.languageSaved'))
      setTimeout(() => window.api.relaunch(), 350)
    }
    setPendingLanguage(null)
  }

  const savePaths = async (): Promise<void> => {
    await updateSettings({ paths: { scrcpyDir: pathDraft.scrcpyDir.trim(), adb: pathDraft.adb.trim() } })
    toast('success', t('toast.settingsSaved'), pathDraft.scrcpyDir || t('settings.paths.autodetect'))
  }

  const themeOptions: { value: ThemeMode; label: string; icon: React.JSX.Element }[] = [
    { value: 'system', label: t('settings.appearance.modeSystem'), icon: <Monitor size={15} /> },
    { value: 'light', label: t('settings.appearance.modeLight'), icon: <Sun size={15} /> },
    { value: 'dark', label: t('settings.appearance.modeDark'), icon: <Moon size={15} /> }
  ]

  return (
    <section className="settings" data-testid="settings-root">
      <header className="page-head">
        <div>
          <h1>{t('settings.title')}</h1>
          <p>{t('settings.subtitle')}</p>
        </div>
        <div className="settings-current">
          {currentSection.icon}
          <span>{t(currentSection.labelKey)}</span>
        </div>
      </header>

      <div className={`settings-body ${settingsSection === 'cli' ? 'cli-mode' : ''}`}>
        <nav className="settings-nav" aria-label={t('settings.title')}>
          {SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              className={`settings-nav-item ${settingsSection === section.id ? 'active' : ''}`}
              onClick={() => setSettingsSection(section.id)}
              data-testid={`settings-${section.id}`}
            >
              {section.icon}
              <span>{t(section.labelKey)}</span>
            </button>
          ))}
        </nav>

        <div className={`settings-content ${settingsSection === 'cli' ? 'cli-mode' : ''}`}>
          {settingsSection === 'general' ? (
            <div className="settings-panel">
              <div className="panel-head">
                <h2>{t('settings.general.title')}</h2>
                <p>{t('settings.general.desc')}</p>
              </div>

              <div className="card">
                <Field label={t('settings.general.language')} hint={t('settings.general.languageHint')}>
                  <div className="language-grid">
                    {LANGUAGE_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={`language-card ${settings.language === option.value ? 'active' : ''}`}
                        onClick={() => requestLanguage(option.value)}
                        data-testid={`lang-${option.value}`}
                      >
                        <span className="language-native">{option.value === 'system' ? `${option.native} · ${boot.systemLocale}` : option.native}</span>
                        <span className="language-sub">{option.value === 'system' ? t('settings.appearance.modeSystem') : option.label}</span>
                        {settings.language === option.value ? <Check size={16} className="language-check" /> : null}
                      </button>
                    ))}
                  </div>
                </Field>
                <div className="notice compact">
                  <RotateCcw size={15} />
                  <span>{t('settings.general.languageRestart')} · {t('settings.general.languageHint')}</span>
                </div>
              </div>

              <div className="card danger-zone">
                <div className="card-row">
                  <div>
                    <div className="card-title">{t('settings.general.reset')}</div>
                    <div className="card-desc">{t('settings.general.resetDesc')}</div>
                  </div>
                  <button type="button" className="btn danger" onClick={() => setResetOpen(true)}>
                    <RotateCcw size={15} />
                    {t('common.reset')}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {settingsSection === 'appearance' ? (
            <div className="settings-panel">
              <div className="panel-head">
                <h2>{t('settings.appearance.title')}</h2>
                <p>{t('settings.appearance.desc')}</p>
              </div>

              <div className="card">
                <Field label={t('settings.appearance.mode')}>
                  <Segmented value={settings.themeMode} options={themeOptions} onChange={(value) => void updateSettings({ themeMode: value })} />
                </Field>
                <div className="divider" />
                <Field label={t('settings.appearance.accent')} hint={t('settings.appearance.accentHint')}>
                  <div className="accent-grid">
                    {ACCENTS.map((accent) => (
                      <button
                        key={accent.id}
                        type="button"
                        className={`accent-card ${settings.accent === accent.id ? 'active' : ''}`}
                        onClick={() => void updateSettings({ accent: accent.id })}
                        data-testid={`accent-${accent.id}`}
                      >
                        <span className="accent-swatch" style={{ background: `linear-gradient(135deg, ${accent.color}, ${accent.soft})` }}>
                          {settings.accent === accent.id ? <Check size={16} /> : null}
                        </span>
                        <span className="accent-name">{t(accent.labelKey)}</span>
                      </button>
                    ))}
                  </div>
                </Field>
              </div>

              <div className="card">
                <SwitchRow
                  title={t('settings.appearance.showLabels')}
                  description={t('settings.appearance.showLabelsDesc')}
                  checked={settings.ui.showControlLabels}
                  onChange={(next) => void updateSettings({ ui: { showControlLabels: next } })}
                />
                <div className="divider" />
                <SwitchRow
                  title={t('settings.appearance.animations')}
                  description={t('settings.appearance.animationsDesc')}
                  checked={settings.ui.animateStage}
                  onChange={(next) => void updateSettings({ ui: { animateStage: next } })}
                />
              </div>

              <div className="preview-card">
                <div>
                  <div className="preview-title">{t('settings.appearance.preview')}</div>
                  <div className="preview-desc">{t('settings.appearance.previewDesc')}</div>
                </div>
                <div className="preview-actions">
                  <span className="preview-pill">scrcpy 5.0.1</span>
                  <button type="button" className="btn primary small">
                    {t('settings.appearance.previewButton')}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {settingsSection === 'mirror' ? (
            <div className="settings-panel">
              <div className="panel-head">
                <h2>{t('settings.mirror.title')}</h2>
                <p>{t('settings.mirror.desc')}</p>
              </div>

              <div className="card">
                <div className="grid-2">
                  <Field label={t('settings.mirror.maxSize')} hint={t('settings.mirror.maxSizeHint')}>
                    <select
                      className="input select"
                      value={settings.video.maxSize}
                      onChange={(event) => void updateSettings({ video: { maxSize: Number(event.target.value) } })}
                    >
                      <option value={0}>{t('settings.mirror.native')}</option>
                      {[1920, 1600, 1280, 1024, 800, 640].map((size) => (
                        <option key={size} value={size}>
                          {size} px
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t('settings.mirror.fps')} hint={t('settings.mirror.fpsHint')}>
                    <select
                      className="input select"
                      value={settings.video.maxFps}
                      onChange={(event) => void updateSettings({ video: { maxFps: Number(event.target.value) } })}
                    >
                      {[30, 45, 60, 90, 120, 144].map((fps) => (
                        <option key={fps} value={fps}>
                          {fps} fps
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label={t('settings.mirror.bitrate')} hint={t('settings.mirror.bitrateHint')}>
                  <select
                    className="input select"
                    value={settings.video.bitRate}
                    onChange={(event) => void updateSettings({ video: { bitRate: Number(event.target.value) } })}
                  >
                    {[4_000_000, 6_000_000, 8_000_000, 12_000_000, 16_000_000, 24_000_000, 32_000_000].map((rate) => (
                      <option key={rate} value={rate}>
                        {rate / 1_000_000} Mbps
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="card">
                <SwitchRow
                  title={t('settings.mirror.stayAwake')}
                  description={t('settings.mirror.stayAwakeDesc')}
                  checked={settings.video.stayAwake}
                  onChange={(next) => void updateSettings({ video: { stayAwake: next } })}
                />
                <div className="divider" />
                <SwitchRow
                  title={t('settings.mirror.showTouches')}
                  description={t('settings.mirror.showTouchesDesc')}
                  checked={settings.video.showTouches}
                  onChange={(next) => void updateSettings({ video: { showTouches: next } })}
                />
                <div className="divider" />
                <SwitchRow
                  title={t('settings.mirror.powerOn')}
                  description={t('settings.mirror.powerOnDesc')}
                  checked={settings.video.powerOn}
                  onChange={(next) => void updateSettings({ video: { powerOn: next } })}
                />
                <div className="divider" />
                <SwitchRow
                  title={t('settings.mirror.clipboard')}
                  description={t('settings.mirror.clipboardDesc')}
                  checked={settings.video.clipboardSync}
                  onChange={(next) => void updateSettings({ video: { clipboardSync: next } })}
                />
              </div>
              <div className="notice compact">
                <Info size={15} />
                <span>{t('settings.mirror.applyHint')}</span>
              </div>
            </div>
          ) : null}

          {settingsSection === 'connection' ? (
            <div className="settings-panel">
              <div className="panel-head">
                <h2>{t('settings.connection.title')}</h2>
                <p>{t('settings.connection.desc')}</p>
              </div>
              <div className="card">
                <SwitchRow
                  title={t('settings.connection.autoReconnect')}
                  description={t('settings.connection.autoReconnectDesc')}
                  checked={settings.connection.autoReconnect}
                  onChange={(next) => void updateSettings({ connection: { autoReconnect: next } })}
                />
                <div className="divider" />
                <SwitchRow
                  title={t('settings.connection.autoDetach')}
                  description={t('settings.connection.autoDetachDesc')}
                  checked={settings.ui.autoDetach}
                  onChange={(next) => void updateSettings({ ui: { autoDetach: next } })}
                />
                <div className="divider" />
                <SwitchRow
                  title={t('settings.connection.killAdb')}
                  description={t('settings.connection.killAdbDesc')}
                  checked={settings.connection.killAdbOnExit}
                  onChange={(next) => void updateSettings({ connection: { killAdbOnExit: next } })}
                />
              </div>
            </div>
          ) : null}

          {settingsSection === 'paths' ? (
            <div className="settings-panel">
              <div className="panel-head">
                <h2>{t('settings.paths.title')}</h2>
                <p>{t('settings.paths.desc')}</p>
              </div>

              <div className="card">
                <Field label={t('settings.paths.scrcpyDir')} hint={t('settings.paths.scrcpyDirDesc')}>
                  <div className="input-row">
                    <input
                      className="input mono"
                      value={pathDraft.scrcpyDir}
                      placeholder={boot.paths.scrcpyDir}
                      onChange={(event) => setPathDraft((prev) => ({ ...prev, scrcpyDir: event.target.value }))}
                    />
                    <button type="button" className="btn ghost small" onClick={() => void window.api.openPath(boot.paths.scrcpyDir)} title={t('settings.paths.openFolder')}>
                      <FolderOpen size={15} />
                    </button>
                  </div>
                </Field>
                <Field label={t('settings.paths.adb')} hint={t('settings.paths.adbDesc')}>
                  <input
                    className="input mono"
                    value={pathDraft.adb}
                    placeholder={`${boot.paths.scrcpyDir}\\adb.exe`}
                    onChange={(event) => setPathDraft((prev) => ({ ...prev, adb: event.target.value }))}
                  />
                </Field>
                <div className="button-row">
                  <button type="button" className="btn primary" onClick={() => void savePaths()}>
                    <Save size={15} />
                    {t('common.save')}
                  </button>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => {
                      setPathDraft({ scrcpyDir: '', adb: '' })
                      void updateSettings({ paths: { scrcpyDir: '', adb: '' } })
                    }}
                  >
                    <FolderSearch size={15} />
                    {t('settings.paths.autodetect')}
                  </button>
                </div>
              </div>

              <div className="card">
                <div className="card-title">{t('settings.paths.detected')}</div>
                <div className="version-grid">
                  <div className="version-item">
                    <span>scrcpy</span>
                    <strong>{boot.scrcpyVersion ?? t('common.unknown')}</strong>
                  </div>
                  <div className="version-item">
                    <span>adb</span>
                    <strong>{boot.adbVersion ?? t('common.unknown')}</strong>
                  </div>
                  <div className="version-item">
                    <span>server</span>
                    <strong>5.0.1</strong>
                  </div>
                </div>
                <div className="field-hint mono">{boot.paths.adb}</div>
              </div>
              <div className="notice compact">
                <Info size={15} />
                <span>{t('settings.paths.restartHint')}</span>
              </div>
            </div>
          ) : null}

          {settingsSection === 'cli' ? <CliConsole /> : null}

          {settingsSection === 'plugins' ? <PluginsSettings /> : null}

          {settingsSection === 'about' ? (
            <div className="settings-panel">
              <div className="panel-head">
                <h2>{t('settings.about.title')}</h2>
                <p>{t('settings.about.desc')}</p>
              </div>

              <div className="about-hero">
                <Logo size={88} />
                <div>
                  <h3>Scrcpy-GUI</h3>
                  <p>{t('app.tagline')}</p>
                  <span className="about-version">v{boot.version}</span>
                  <span className="about-author">{t('settings.about.madeBy')}</span>
                </div>
              </div>

              <div className="about-developer">
                <div>
                  <span className="field-label">{t('settings.about.developer')}</span>
                  <strong>{APP_AUTHOR}</strong>
                  <span className="about-repo-url">{APP_HOMEPAGE}</span>
                </div>
                <button type="button" className="btn ghost" onClick={() => void window.api.openExternal(APP_HOMEPAGE)}>
                  <GitBranch size={15} />
                  {t('settings.about.repo')}
                  <ExternalLink size={13} />
                </button>
              </div>

              <div className="version-grid wide">
                <div className="version-item">
                  <span>{t('settings.about.version')}</span>
                  <strong>{boot.version}</strong>
                </div>
                <div className="version-item">
                  <span>{t('settings.about.scrcpy')}</span>
                  <strong>{boot.scrcpyVersion ?? '5.0.1'}</strong>
                </div>
                <div className="version-item">
                  <span>{t('settings.about.adb')}</span>
                  <strong>{boot.adbVersion ?? '—'}</strong>
                </div>
              </div>

              <div className="card">
                <div className="card-title">
                  <ShieldCheck size={16} />
                  {t('settings.about.license')}
                </div>
                <p className="card-desc">{t('settings.about.licenseDesc')}</p>
                <div className="button-row">
                  <button type="button" className="btn ghost" onClick={() => void window.api.openExternal('https://github.com/Genymobile/scrcpy')}>
                    <GitBranch size={15} />
                    {t('settings.about.github')}
                  </button>
                  <button type="button" className="btn ghost" onClick={() => void window.api.openExternal('https://scrcpyapp.org/quickstart/')}>
                    <BookOpen size={15} />
                    {t('settings.about.docs')}
                    <ExternalLink size={13} />
                  </button>
                </div>
              </div>

              <div className="about-foot">
                <Languages size={15} />
                <span>
                  {t('settings.about.madeBy')} · {t('settings.about.builtWith')}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <Modal
        open={pendingLanguage !== null}
        onClose={() => setPendingLanguage(null)}
        title={t('modal.languageTitle')}
        description={t('modal.languageDesc')}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setPendingLanguage(null)}>
              {t('modal.cancelRestart')}
            </button>
            <button type="button" className="btn primary" onClick={() => void confirmLanguage()}>
              <RotateCcw size={15} />
              {t('modal.restartNow')}
            </button>
          </>
        }
      >
        <div className="language-confirm">
          <Languages size={18} />
          <span>{LANGUAGE_OPTIONS.find((option) => option.value === pendingLanguage)?.native ?? ''}</span>
        </div>
      </Modal>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t('modal.resetTitle')}
        description={t('modal.resetDesc')}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setResetOpen(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                void resetAll()
                setResetOpen(false)
              }}
            >
              <RotateCcw size={15} />
              {t('common.reset')}
            </button>
          </>
        }
      />
    </section>
  )
}
