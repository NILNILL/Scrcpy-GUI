import { useEffect, useRef, useState } from 'react'
import { Check, Move } from 'lucide-react'
import type { SessionInfo, TapButtonConfig } from '@shared/types'
import { cloneTapAssistData } from '@shared/plugins'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import { useTapAssist } from '../plugins/useTapAssist'

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function TapAssistOverlay({
  session,
  editing,
  onDoneEdit
}: {
  session: SessionInfo
  editing: boolean
  onDoneEdit: () => void
}): React.JSX.Element | null {
  const { sendControl } = useApp()
  const { t } = useI18n()
  const { enabled, data, save, resolve } = useTapAssist()
  const hostRef = useRef<HTMLDivElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const [rect, setRect] = useState<Rect>({ left: 0, top: 0, width: 0, height: 0 })
  const [pressedId, setPressedId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragPos, setDragPos] = useState({ x: 0.5, y: 0.5 })
  const deviceKey = session.deviceKey || session.serial
  const scheme = resolve(deviceKey)
  const visible = enabled && session.status === 'streaming' && session.width > 0 && session.height > 0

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

  useEffect(() => {
    if (!visible) return
    const known = data.knownDevices[deviceKey]
    const mapped = data.deviceSchemes[deviceKey]
    const name = session.deviceName || session.serial
    if (known && mapped && known.name === name) return
    const next = cloneTapAssistData(data)
    if (!next.deviceSchemes[deviceKey]) next.deviceSchemes[deviceKey] = next.selectedSchemeId
    next.knownDevices[deviceKey] = { name, lastSeen: Date.now() }
    void save(next)
  }, [data, deviceKey, save, session.deviceName, session.serial, visible])

  if (!visible || !scheme) return null

  const sendTouch = (action: 0 | 1, button: TapButtonConfig): void => {
    sendControl(session.id, {
      type: 'touch',
      action,
      x: Math.round(button.x * session.width),
      y: Math.round(button.y * session.height),
      screenWidth: session.width,
      screenHeight: session.height,
      pressure: action === 0 ? 1 : 0,
      pointerId: -1,
      actionButton: action === 0 ? 1 : 0,
      buttons: action === 0 ? 1 : 0
    })
  }

  const startDrag = (event: React.PointerEvent<HTMLButtonElement>, button: TapButtonConfig): void => {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragId(button.id)
    setDragPos({ x: button.x, y: button.y })
  }

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>): void => {
    if (!dragId) return
    const surface = surfaceRef.current?.getBoundingClientRect()
    if (!surface || surface.width === 0 || surface.height === 0) return
    setDragPos({
      x: clamp((event.clientX - surface.left) / surface.width, 0.02, 0.98),
      y: clamp((event.clientY - surface.top) / surface.height, 0.02, 0.98)
    })
  }

  const finishPress = (event: React.PointerEvent<HTMLButtonElement>, button: TapButtonConfig): void => {
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* ignore */
    }
    if (editing) {
      if (dragId === button.id) {
        const next = cloneTapAssistData(data)
        const targetScheme = next.schemes.find((item) => item.id === scheme.id)
        const targetButton = targetScheme?.buttons.find((item) => item.id === button.id)
        if (targetScheme && targetButton) {
          targetButton.x = Number(dragPos.x.toFixed(4))
          targetButton.y = Number(dragPos.y.toFixed(4))
          targetScheme.updatedAt = Date.now()
          void save(next)
        }
      }
      setDragId(null)
      return
    }
    if (pressedId === button.id) {
      sendTouch(1, button)
      setPressedId(null)
    }
  }

  return (
    <div className="tap-layer" ref={hostRef} data-testid="tap-overlay">
      <div className="tap-surface" ref={surfaceRef} style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}>
        {scheme.buttons.map((button) => {
          const dragging = dragId === button.id
          const x = dragging ? dragPos.x : button.x
          const y = dragging ? dragPos.y : button.y
          return (
            <button
              key={button.id}
              type="button"
              className={`tap-ball ${pressedId === button.id ? 'pressed' : ''} ${editing ? 'editing' : ''} ${dragging ? 'dragging' : ''}`}
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              title={editing ? t('plugins.tap.dragHint') : `${button.label} · ${t('plugins.tap.tapHint')}`}
              aria-label={button.label}
              data-testid={`tap-ball-${button.id}`}
              onPointerDown={(event) => {
                event.preventDefault()
                event.stopPropagation()
                if (editing) {
                  startDrag(event, button)
                  return
                }
                event.currentTarget.setPointerCapture(event.pointerId)
                setPressedId(button.id)
                sendTouch(0, button)
              }}
              onPointerMove={onPointerMove}
              onPointerUp={(event) => finishPress(event, button)}
              onPointerCancel={(event) => {
                if (!editing) {
                  sendTouch(1, button)
                  setPressedId(null)
                }
                setDragId(null)
                try {
                  event.currentTarget.releasePointerCapture(event.pointerId)
                } catch {
                  /* ignore */
                }
              }}
              onContextMenu={(event) => event.preventDefault()}
            >
              <span>{button.label}</span>
            </button>
          )
        })}
      </div>

      {editing ? (
        <div className="tap-edit-bar">
          <Move size={14} />
          <span>{t('plugins.tap.editHint')}</span>
          <button type="button" className="btn primary small" onClick={onDoneEdit} data-testid="tap-edit-done">
            <Check size={14} />
            {t('plugins.tap.finish')}
          </button>
        </div>
      ) : null}
    </div>
  )
}
