import { useCallback, useEffect, useRef, useState } from 'react'
import { BatteryMedium, Crosshair, ExternalLink, Keyboard, Maximize2, Minimize2, MoreHorizontal, MousePointerClick, Radio, RefreshCw, X } from 'lucide-react'
import type { SessionInfo } from '@shared/types'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import { ControlBar } from './ControlBar'
import { TapAssistOverlay } from './TapAssistOverlay'
import { TapAssistPanel } from './TapAssistPanel'
import { VideoCanvas, type VideoCanvasHandle } from './VideoCanvas'
import { Modal } from './ui'
import { useTapAssist } from '../plugins/useTapAssist'

export function DevicePane({
  session,
  focused,
  onFocus,
  windowMode = false
}: {
  session: SessionInfo
  focused: boolean
  onFocus: () => void
  windowMode?: boolean
}): React.JSX.Element {
  const { disconnectDevice, connectDevice, toast, sendControl, detachDevice, fullscreenId, setFullscreenId } = useApp()
  const { t } = useI18n()
  const paneRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<VideoCanvasHandle>(null)
  const [keyboardEnabled, setKeyboardEnabled] = useState(false)
  const [textOpen, setTextOpen] = useState(false)
  const [text, setText] = useState('')
  const [recording, setRecording] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [tapPanelOpen, setTapPanelOpen] = useState(false)
  const [tapEditing, setTapEditing] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)
  const isFullscreen = fullscreenId === session.id
  const connection = session.serial.includes(':') ? t('home.wifi') : t('home.usb')
  const { enabled: tapEnabled } = useTapAssist()

  useEffect(() => {
    if (!tapEnabled) {
      setTapPanelOpen(false)
      setTapEditing(false)
    }
  }, [tapEnabled])

  useEffect(() => {
    if (!moreOpen) return
    const onDown = (event: MouseEvent): void => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setMoreOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [moreOpen])

  const toggleFullscreen = useCallback(() => {
    setFullscreenId(isFullscreen ? null : session.id)
  }, [isFullscreen, session.id, setFullscreenId])

  const retry = useCallback(async () => {
    if (windowMode) {
      const result = await window.api.reconnect(session.id)
      if (!result.ok) {
        toast('error', t('toast.connectFailed'), result.error)
      }
      return
    }
    const serial = session.serial
    await disconnectDevice(session.id)
    await connectDevice(serial)
  }, [connectDevice, disconnectDevice, session.id, session.serial, t, toast, windowMode])

  const toggleRecord = useCallback(async () => {
    const handle = videoRef.current
    if (!handle) return
    if (handle.isRecording()) {
      await handle.stopRecording()
      setRecording(false)
    } else {
      const started = await handle.startRecording()
      if (!started) toast('error', t('toast.recordingFailed'), t('stage.videoStarting'))
      else setRecording(true)
    }
  }, [t, toast])

  const sendText = useCallback(() => {
    if (!text.trim()) return
    sendControl(session.id, { type: 'injectText', text })
    setText('')
    setTextOpen(false)
  }, [sendControl, session.id, text])

  const canShowVideo = session.status === 'streaming'

  return (
    <div ref={paneRef} className={`device-pane ${focused ? 'focused' : ''} ${isFullscreen ? 'is-fullscreen' : ''}`} data-testid={`pane-${session.id}`}>
      <header className="pane-head">
        <div className="pane-title">
          <span className={`live-dot ${session.status}`} />
          <div className="pane-name">
            <h3>{session.deviceName || session.serial}</h3>
            <div className="pane-meta">
              {session.width > 0 ? `${session.width} × ${session.height}` : t('stage.videoStarting')}
              {session.fps ? ` · ${session.fps} FPS` : ''}
              {` · ${connection}`}
            </div>
          </div>
        </div>

        <div className="pane-badges">
          {recording ? (
            <span className="pill recording">
              <Radio size={12} className="pulse" />
              {t('stage.recording')}
            </span>
          ) : null}
          {session.battery !== undefined ? (
            <span className="pill">
              <BatteryMedium size={13} />
              {session.battery}%
            </span>
          ) : null}
          {!focused ? (
            <button type="button" className="icon-btn ghost" onClick={onFocus} title={t('stage.focus')} aria-label={t('stage.focus')}>
              <Crosshair size={16} />
            </button>
          ) : null}
          {!windowMode ? (
            <button
              type="button"
              className="icon-btn ghost"
              onClick={() => void detachDevice(session.id)}
              title={t('detach.popOut')}
              aria-label={t('detach.popOut')}
              data-testid="popout-device"
            >
              <ExternalLink size={16} />
            </button>
          ) : null}
          <div className="pane-more" ref={moreRef}>
            <button
              type="button"
              className={`icon-btn ghost ${moreOpen ? 'active' : ''}`}
              onClick={() => setMoreOpen((prev) => !prev)}
              title={t('control.more')}
              aria-label={t('control.more')}
              data-testid="pane-more"
            >
              <MoreHorizontal size={17} />
            </button>
            {moreOpen ? (
              <div className="popover pane-menu">
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setMoreOpen(false)
                    void retry()
                  }}
                >
                  <RefreshCw size={15} />
                  {t('control.restartVideo')}
                </button>
                <button
                  type="button"
                  className="popover-item"
                  onClick={() => {
                    setMoreOpen(false)
                    sendControl(session.id, { type: 'openHardKeyboardSettings' })
                  }}
                >
                  <Keyboard size={15} />
                  {t('control.hardKeyboard')}
                </button>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="icon-btn ghost"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? t('stage.exitFullscreen') : t('stage.fullscreen')}
            aria-label={isFullscreen ? t('stage.exitFullscreen') : t('stage.fullscreen')}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          {!windowMode ? (
            <button
              type="button"
              className="icon-btn ghost danger-hover"
              onClick={() => void disconnectDevice(session.id)}
              title={t('control.disconnect')}
              aria-label={t('control.disconnect')}
            >
              <X size={17} />
            </button>
          ) : null}
        </div>
      </header>

      <div className={`video-stage ${canShowVideo ? '' : 'placeholder'}`}>
        <VideoCanvas
          ref={videoRef}
          session={session}
          keyboardEnabled={keyboardEnabled}
          onRetry={() => void retry()}
          onRecordingChange={setRecording}
          onExitKeyboard={() => setKeyboardEnabled(false)}
        />
        {tapEnabled && session.status === 'streaming' ? (
          <>
            <TapAssistOverlay session={session} editing={tapEditing} onDoneEdit={() => setTapEditing(false)} />
            {!tapEditing ? (
              <button type="button" className="tap-open" onClick={() => setTapPanelOpen(true)} data-testid="tap-open" title={t('plugins.tap.panelTitle')}>
                <MousePointerClick size={14} />
                <span>{t('plugins.tap.short')}</span>
              </button>
            ) : null}
          </>
        ) : null}
        {session.status === 'error' ? (
          <div className="pane-error">
            <div className="pane-error-title">{t('stage.errorTitle')}</div>
            <div className="pane-error-desc">{t('stage.errorHint')}</div>
            {session.error ? <code className="pane-error-raw">{session.error}</code> : null}
            <div className="pane-error-actions">
              <button type="button" className="btn primary small" onClick={() => void retry()}>
                {t('stage.reconnect')}
              </button>
              <button type="button" className="btn ghost small" onClick={() => void disconnectDevice(session.id)}>
                {t('control.disconnect')}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <ControlBar
        session={session}
        keyboardEnabled={keyboardEnabled}
        recording={recording}
        onToggleKeyboard={() => setKeyboardEnabled((prev) => !prev)}
        onOpenText={() => setTextOpen(true)}
        onToggleFullscreen={() => void toggleFullscreen()}
        onToggleRecord={() => void toggleRecord()}
      />

      <Modal
        open={textOpen}
        onClose={() => setTextOpen(false)}
        title={t('text.title')}
        description={t('text.desc')}
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setTextOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn primary" onClick={sendText} disabled={!text.trim()}>
              {t('text.send')}
            </button>
          </>
        }
      >
        <textarea
          className="input textarea"
          rows={5}
          autoFocus
          value={text}
          placeholder={t('text.placeholder')}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) sendText()
          }}
        />
        <div className="text-tools">
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              void window.api.readClipboard().then((value) => setText(value || ''))
            }}
          >
            {t('text.readClipboard')}
          </button>
          <span className="field-hint">{t('text.hint')}</span>
        </div>
      </Modal>

      <TapAssistPanel
        session={session}
        open={tapPanelOpen}
        onClose={() => setTapPanelOpen(false)}
        onStartEdit={() => {
          setTapPanelOpen(false)
          setTapEditing(true)
        }}
      />
    </div>
  )
}
