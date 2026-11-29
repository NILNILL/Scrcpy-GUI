import { useEffect, useRef, useState } from 'react'
import type { SessionInfo } from '@shared/types'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import { usePluginHost } from './PluginHost'
import type { LoadedPlugin } from './types'

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

function PluginDeviceMount({ plugin, session, active }: { plugin: LoadedPlugin; session: SessionInfo; active: boolean }): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const host = usePluginHost()
  const { toast, openSettings } = useApp()
  const { locale } = useI18n()
  const latest = useRef({ host, toast, openSettings, locale, active })
  latest.current = { host, toast, openSettings, locale, active }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const ctx = {
      session,
      container,
      locale: latest.current.locale,
      isActive: () => latest.current.active,
      sendKey: (keyCode: number, action: 'down' | 'up') => {
        void window.api.sendControl(session.id, { type: 'key', keycode: keyCode, action, metastate: 0 })
      },
      getData: <T,>() => latest.current.host.getData(plugin.manifest.id) as T | null,
      saveData: (data: unknown) => latest.current.host.saveData(plugin.manifest.id, data),
      notify: (message: string, kind: 'info' | 'success' | 'error' = 'info') => latest.current.toast(kind, message),
      openSettings: () => latest.current.openSettings('plugins')
    }
    const handles = plugin.deviceMounts.map((mount) => mount(ctx))
    return () => {
      for (const handle of handles) {
        try {
          handle?.destroy?.()
        } catch {
          /* ignore plugin cleanup errors */
        }
      }
    }
    // The plugin owns its DOM and data; only remount when the device changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plugin, session.id, session.deviceKey])

  return <div className="plugin-device-mount" ref={containerRef} data-plugin-id={plugin.manifest.id} />
}

export function PluginOverlayHost({ session, active }: { session: SessionInfo; active: boolean }): React.JSX.Element | null {
  const { loaded } = usePluginHost()
  const hostRef = useRef<HTMLDivElement>(null)
  const [rect, setRect] = useState<Rect>({ left: 0, top: 0, width: 0, height: 0 })
  const visible = loaded.length > 0 && session.status === 'streaming' && session.width > 0 && session.height > 0

  useEffect(() => {
    const host = hostRef.current
    const parent = host?.parentElement
    if (!parent || !visible) return
    const update = (): void => {
      const pw = parent.clientWidth
      const ph = parent.clientHeight
      const ar = session.width / session.height
      if (!pw || !ph || !ar) return
      let width = pw
      let height = width / ar
      if (height > ph) {
        height = ph
        width = height * ar
      }
      setRect({ left: (pw - width) / 2, top: (ph - height) / 2, width, height })
    }
    const observer = new ResizeObserver(update)
    observer.observe(parent)
    update()
    return () => observer.disconnect()
  }, [session.width, session.height, visible])

  if (!visible) return null

  return (
    <div className="plugin-layer" ref={hostRef} data-testid="plugin-overlay-host">
      <div className="plugin-surface" style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}>
        {loaded.map((plugin) => (
          <PluginDeviceMount key={plugin.manifest.id} plugin={plugin} session={session} active={active} />
        ))}
      </div>
    </div>
  )
}

export function PluginSettingsMount({ plugin }: { plugin: LoadedPlugin }): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const host = usePluginHost()
  const { toast } = useApp()
  const { locale } = useI18n()
  const latest = useRef({ host, toast, locale })
  latest.current = { host, toast, locale }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const ctx = {
      container,
      locale: latest.current.locale,
      getData: <T,>() => latest.current.host.getData(plugin.manifest.id) as T | null,
      saveData: (data: unknown) => latest.current.host.saveData(plugin.manifest.id, data),
      notify: (message: string, kind: 'info' | 'success' | 'error' = 'info') => latest.current.toast(kind, message)
    }
    const handles = plugin.settingsMounts.map((mount) => mount(ctx))
    return () => {
      for (const handle of handles) {
        try {
          handle?.destroy?.()
        } catch {
          /* ignore plugin cleanup errors */
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plugin])

  return <div className="plugin-settings-mount" ref={containerRef} data-plugin-id={plugin.manifest.id} />
}
