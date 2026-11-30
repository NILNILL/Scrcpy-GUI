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

function PluginDeviceMount({ plugin, session, active, orientation, onFocus }: { plugin: LoadedPlugin; session: SessionInfo; active: boolean; orientation: string; onFocus: () => void }): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const host = usePluginHost()
  const { toast, openSettings } = useApp()
  const { locale } = useI18n()
  const latest = useRef({ host, toast, openSettings, locale, active, session, onFocus })
  latest.current = { host, toast, openSettings, locale, active, session, onFocus }

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const ctx = {
      session,
      container,
      locale: latest.current.locale,
      isActive: () => latest.current.active,
      focus: () => {
        latest.current.onFocus()
        void window.api.focusWindow()
      },
      sendTouch: (x: number, y: number, action: 'down' | 'up', pointerId = -1) => {
        const current = latest.current.session
        if (!current.width || !current.height) return
        const pressed = action === 'down'
        void window.api.sendControl(current.id, {
          type: 'touch',
          action: pressed ? 0 : 1,
          x: Math.round(Math.max(0, Math.min(1, x)) * current.width),
          y: Math.round(Math.max(0, Math.min(1, y)) * current.height),
          screenWidth: current.width,
          screenHeight: current.height,
          pressure: pressed ? 1 : 0,
          pointerId,
          actionButton: pressed ? 1 : 0,
          buttons: pressed ? 1 : 0
        })
      },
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
    // The plugin owns its DOM and data; remount when the device or its
    // orientation changes so the correct portrait/landscape layout is used.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plugin, session.id, session.deviceKey, orientation])

  return <div className="plugin-device-mount" ref={containerRef} data-plugin-id={plugin.manifest.id} />
}

export function PluginOverlayHost({ session, active, onFocus }: { session: SessionInfo; active: boolean; onFocus: () => void }): React.JSX.Element | null {
  const { loaded } = usePluginHost()
  const hostRef = useRef<HTMLDivElement>(null)
  const [rect, setRect] = useState<Rect>({ left: 0, top: 0, width: 0, height: 0 })
  const visible = loaded.length > 0 && session.status === 'streaming' && session.width > 0 && session.height > 0
  const orientation = session.width >= session.height ? 'landscape' : 'portrait'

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
          <PluginDeviceMount key={plugin.manifest.id} plugin={plugin} session={session} active={active} orientation={orientation} onFocus={onFocus} />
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
      notify: (message: string, kind: 'info' | 'success' | 'error' = 'info') => latest.current.toast(kind, message),
      saveTextFile: (name: string, content: string) => window.api.saveTextFile(name, content),
      openTextFile: () => window.api.openTextFile()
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
