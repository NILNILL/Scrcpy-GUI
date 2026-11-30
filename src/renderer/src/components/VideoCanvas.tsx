import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { CircleAlert, Loader2, Radio } from 'lucide-react'
import type { SessionInfo, VideoChunk } from '@shared/types'
import { ANDROID_KEY } from '@shared/types'
import { useI18n } from '../i18n'
import { useApp } from '../state/store'

export interface VideoCanvasHandle {
  startRecording: () => Promise<boolean>
  stopRecording: () => Promise<void>
  isRecording: () => boolean
}

interface VideoCanvasProps {
  session: SessionInfo
  keyboardEnabled: boolean
  onRetry: () => void
  onRecordingChange?: (recording: boolean) => void
  onExitKeyboard?: () => void
}

function extractNal(data: Uint8Array, wantedType: number): Uint8Array | null {
  for (let i = 0; i + 4 < data.length; i += 1) {
    if (data[i] !== 0 || data[i + 1] !== 0) continue
    let headerIndex = -1
    if (data[i + 2] === 1) headerIndex = i + 3
    else if (data[i + 2] === 0 && data[i + 3] === 1) headerIndex = i + 4
    if (headerIndex < 0) continue
    const nalType = data[headerIndex] & 0x1f
    if (nalType !== wantedType) continue
    let end = data.length
    for (let j = headerIndex + 1; j + 3 < data.length; j += 1) {
      if (data[j] === 0 && data[j + 1] === 0 && (data[j + 2] === 1 || (data[j + 2] === 0 && data[j + 3] === 1))) {
        end = j
        break
      }
    }
    return data.subarray(headerIndex, end)
  }
  return null
}

function avcCodecFrom(data: Uint8Array): string | null {
  const sps = extractNal(data, 7)
  if (!sps || sps.length < 4) return null
  const hex = (value: number): string => value.toString(16).padStart(2, '0')
  return `avc1.${hex(sps[1])}${hex(sps[2])}${hex(sps[3])}`
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

const KEY_MAP: Record<string, number> = {
  Enter: ANDROID_KEY.ENTER,
  Backspace: ANDROID_KEY.DEL,
  Delete: 112,
  Tab: ANDROID_KEY.TAB,
  Escape: ANDROID_KEY.ESCAPE,
  ArrowUp: ANDROID_KEY.DPAD_UP,
  ArrowDown: ANDROID_KEY.DPAD_DOWN,
  ArrowLeft: ANDROID_KEY.DPAD_LEFT,
  ArrowRight: ANDROID_KEY.DPAD_RIGHT,
  Home: ANDROID_KEY.MOVE_HOME,
  End: ANDROID_KEY.MOVE_END,
  PageUp: ANDROID_KEY.PAGE_UP,
  PageDown: ANDROID_KEY.PAGE_DOWN,
  ' ': ANDROID_KEY.SPACE
}

export const VideoCanvas = forwardRef<VideoCanvasHandle, VideoCanvasProps>(function VideoCanvas(
  { session, keyboardEnabled, onRetry, onRecordingChange, onExitKeyboard },
  ref
) {
  const { t } = useI18n()
  const { toast } = useApp()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const decoderRef = useRef<VideoDecoder | null>(null)
  const configuredRef = useRef(false)
  const configPartsRef = useRef<Uint8Array[]>([])
  const lastTimestampRef = useRef(0)
  const liveRef = useRef(false)
  const droppingRef = useRef(0)
  const sessionRef = useRef(session)
  sessionRef.current = session
  const [state, setState] = useState<'waiting' | 'live' | 'error'>('waiting')
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const [decoderEpoch, setDecoderEpoch] = useState(0)
  const lastDimensionsRef = useRef({ width: session.width, height: session.height })
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recChunksRef = useRef<Blob[]>([])
  const recorderStreamRef = useRef<MediaStream | null>(null)
  const activePointerRef = useRef(false)
  const recordingRef = useRef(false)
  const fitCanvasRef = useRef<() => void>(() => {})

  // The canvas is an object-fit replacement element. Relying on object-fit
  // alone leaves the old portrait box in place after the phone rotates until
  // the window is resized. Fit the canvas to the current frame explicitly and
  // observe the wrapper so a rotate/resize immediately produces a new box.
  const fitCanvas = useCallback((): void => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const vw = canvas.width
    const vh = canvas.height
    const cw = wrap.clientWidth
    const ch = wrap.clientHeight
    if (!vw || !vh || !cw || !ch) return
    const scale = Math.min(cw / vw, ch / vh)
    canvas.style.width = `${Math.max(1, Math.floor(vw * scale))}px`
    canvas.style.height = `${Math.max(1, Math.floor(vh * scale))}px`
  }, [])
  fitCanvasRef.current = fitCanvas

  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    const observer = new ResizeObserver(() => fitCanvas())
    observer.observe(wrap)
    window.addEventListener('resize', fitCanvas)
    fitCanvas()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fitCanvas)
    }
  }, [fitCanvas])

  const configureDecoder = useCallback((codec: string): boolean => {
    const decoder = decoderRef.current
    if (!decoder) return false
    const config: VideoDecoderConfig = {
      codec,
      codedWidth: sessionRef.current.width || undefined,
      codedHeight: sessionRef.current.height || undefined,
      optimizeForLatency: true,
      hardwareAcceleration: 'no-preference'
    }
    const attempts = [config]
    if (codec.startsWith('avc1')) {
      for (const fallback of ['avc1.42E01E', 'avc1.4D401E', 'avc1.640028']) {
        if (fallback !== codec) attempts.push({ ...config, codec: fallback })
      }
    }
    for (const attempt of attempts) {
      try {
        decoder.configure(attempt)
        configuredRef.current = true
        return true
      } catch {
        /* try the next profile */
      }
    }
    return false
  }, [])

  useEffect(() => {
    if (typeof VideoDecoder === 'undefined') {
      setState('error')
      setError('This build of Electron does not support WebCodecs video decoding.')
      return
    }
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { alpha: false, desynchronized: true }) ?? null

    const decoder = new VideoDecoder({
      output: (frame) => {
        try {
          const target = canvasRef.current
          if (!target || !ctx) {
            frame.close()
            return
          }
          const width = frame.displayWidth || frame.codedWidth
          const height = frame.displayHeight || frame.codedHeight
          if (!width || !height) {
            frame.close()
            return
          }
          if (target.width !== width || target.height !== height) {
            target.width = width
            target.height = height
            fitCanvasRef.current()
          }
          ctx.drawImage(frame, 0, 0, width, height)
          frame.close()
          if (!liveRef.current) {
            liveRef.current = true
            setState('live')
          }
        } catch (err) {
          try {
            frame.close()
          } catch {
            /* ignore */
          }
          setError(err instanceof Error ? err.message : String(err))
          setState('error')
        }
      },
      error: (err) => {
        setError(err.message || 'Video decoder error')
        setState('error')
      }
    })
    decoderRef.current = decoder
    configuredRef.current = false
    configPartsRef.current = []
    liveRef.current = false
    setState('waiting')
    setError('')

    const handleChunk = (chunk: VideoChunk): void => {
      if (chunk.id !== sessionRef.current.id) return
      let data = chunk.data
      if (chunk.kind === 'config') {
        configPartsRef.current.push(data)
        return
      }
      // A decoder attached mid-stream must wait for the next key frame; it has
      // no SPS/PPS yet. Feeding it a delta frame would put it in an error state.
      if (!configuredRef.current && chunk.kind !== 'key') return
      if (configPartsRef.current.length > 0 && chunk.kind === 'key') {
        data = concat([...configPartsRef.current, data])
        configPartsRef.current = []
      }
      if (!configuredRef.current) {
        const detected = sessionRef.current.codec === 'h265' ? null : avcCodecFrom(data)
        const codec = detected || (sessionRef.current.codec === 'h265' ? 'hvc1.1.6.L93.B0' : 'avc1.42E01E')
        if (!configureDecoder(codec)) {
          setError(`The decoder rejected the stream codec (${codec}).`)
          setState('error')
          return
        }
      }
      if (decoder.state !== 'configured') return
      if (decoder.decodeQueueSize > 6 && chunk.kind !== 'key') {
        droppingRef.current += 1
        return
      }
      const timestamp = Math.max(chunk.pts || 0, lastTimestampRef.current + 1)
      lastTimestampRef.current = timestamp
      try {
        decoder.decode(
          new EncodedVideoChunk({
            type: chunk.kind === 'key' ? 'key' : 'delta',
            timestamp,
            data
          })
        )
      } catch (err) {
        if (chunk.kind === 'key') {
          setError(err instanceof Error ? err.message : String(err))
          setState('error')
        }
      }
    }

    const unsubscribe = window.api.onVideoChunk(handleChunk)

    // A decoder that starts in the middle of a stream has no SPS/PPS or key
    // frame yet. If nothing arrives shortly, ask the server to reset the video
    // encoder, which produces a fresh config + key frame.
    const resetTimer = setTimeout(() => {
      if (!liveRef.current) {
        void window.api.sendControl(sessionRef.current.id, { type: 'resetVideo' })
      }
    }, 2500)

    return () => {
      clearTimeout(resetTimer)
      unsubscribe()
      try {
        if (decoder.state !== 'closed') decoder.close()
      } catch {
        /* ignore */
      }
      decoderRef.current = null
    }
  }, [configureDecoder, session.id, decoderEpoch])

  // A new session header means the display was rotated or resized: recreate the
  // decoder so it picks up the new coded size and SPS.
  useEffect(() => {
    const previous = lastDimensionsRef.current
    const changed =
      previous.width > 0 &&
      previous.height > 0 &&
      session.width > 0 &&
      session.height > 0 &&
      (previous.width !== session.width || previous.height !== session.height)
    lastDimensionsRef.current = { width: session.width, height: session.height }
    if (changed) {
      setDecoderEpoch((value) => value + 1)
      requestAnimationFrame(() => fitCanvasRef.current())
    }
  }, [session.width, session.height])

  const stopRecordingInternal = useCallback(async () => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state === 'inactive') return
    try {
      recorder.stop()
    } catch {
      /* ignore */
    }
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      isRecording: () => recordingRef.current,
      startRecording: async () => {
        const canvas = canvasRef.current
        if (!canvas || recordingRef.current || canvas.width === 0) return false
        try {
          const stream = canvas.captureStream(60)
          recorderStreamRef.current = stream
          const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
          const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16_000_000 })
          recChunksRef.current = []
          recorder.ondataavailable = (event) => {
            if (event.data.size > 0) recChunksRef.current.push(event.data)
          }
          recorder.onstop = async () => {
            const chunks = recChunksRef.current
            recChunksRef.current = []
            recordingRef.current = false
            setRecording(false)
            onRecordingChange?.(false)
            if (chunks.length === 0) return
            const blob = new Blob(chunks, { type: 'video/webm' })
            const buffer = new Uint8Array(await blob.arrayBuffer())
            const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
            const result = await window.api.saveRecording(buffer, `${(sessionRef.current.model || 'scrcpy').replace(/[^\w-]+/g, '_')}_${stamp}.webm`)
            if (result.ok) toast('success', t('toast.recordingSaved'), result.path)
            else if (!result.canceled) toast('error', t('toast.recordingFailed'))
          }
          recorder.start(1000)
          recorderRef.current = recorder
          recordingRef.current = true
          setRecording(true)
          onRecordingChange?.(true)
          return true
        } catch {
          return false
        }
      },
      stopRecording: async () => {
        await stopRecordingInternal()
        recorderStreamRef.current?.getTracks().forEach((track) => track.stop())
        recorderStreamRef.current = null
        recorderRef.current = null
      }
    }),
    [onRecordingChange, stopRecordingInternal]
  )

  useEffect(() => {
    return () => {
      recorderStreamRef.current?.getTracks().forEach((track) => track.stop())
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop()
        } catch {
          /* ignore */
        }
      }
    }
  }, [])

  const mapPoint = (clientX: number, clientY: number): { x: number; y: number; vw: number; vh: number } | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const vw = canvas.width
    const vh = canvas.height
    if (!vw || !vh || rect.width === 0 || rect.height === 0) return null
    const scale = Math.min(rect.width / vw, rect.height / vh)
    const offsetX = (rect.width - vw * scale) / 2
    const offsetY = (rect.height - vh * scale) / 2
    const x = (clientX - rect.left - offsetX) / scale
    const y = (clientY - rect.top - offsetY) / scale
    return {
      x: Math.max(0, Math.min(vw, x)),
      y: Math.max(0, Math.min(vh, y)),
      vw,
      vh
    }
  }

  const sendTouch = (action: 0 | 1 | 2, point: { x: number; y: number; vw: number; vh: number }, pressed: boolean): void => {
    void window.api.sendControl(session.id, {
      type: 'touch',
      action,
      x: Math.round(point.x),
      y: Math.round(point.y),
      screenWidth: point.vw,
      screenHeight: point.vh,
      pressure: pressed ? 1 : 0,
      pointerId: -1,
      actionButton: action === 0 ? 1 : 0,
      buttons: pressed ? 1 : 0
    })
  }

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    wrapRef.current?.focus()
    const point = mapPoint(event.clientX, event.clientY)
    if (!point) return
    if (event.button === 2) {
      void window.api.sendControl(session.id, { type: 'backOrScreenOn', action: 'down' })
      setTimeout(() => void window.api.sendControl(session.id, { type: 'backOrScreenOn', action: 'up' }), 30)
      return
    }
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    activePointerRef.current = true
    sendTouch(0, point, true)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!activePointerRef.current) return
    const point = mapPoint(event.clientX, event.clientY)
    if (point) sendTouch(2, point, true)
  }

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!activePointerRef.current) return
    activePointerRef.current = false
    const point = mapPoint(event.clientX, event.clientY)
    if (point) sendTouch(1, point, false)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* ignore */
    }
  }

  const onWheel = (event: React.WheelEvent<HTMLCanvasElement>): void => {
    event.preventDefault()
    const point = mapPoint(event.clientX, event.clientY)
    if (!point) return
    const v = Math.max(-8, Math.min(8, -event.deltaY / 100))
    const h = Math.max(-8, Math.min(8, -event.deltaX / 100))
    if (v === 0 && h === 0) return
    void window.api.sendControl(session.id, {
      type: 'scroll',
      x: Math.round(point.x),
      y: Math.round(point.y),
      screenWidth: point.vw,
      screenHeight: point.vh,
      hscroll: h,
      vscroll: v,
      buttons: 0
    })
  }

  const keyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (!keyboardEnabled) return
    const target = event.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return
    if (event.key === 'Escape') {
      event.preventDefault()
      onExitKeyboard?.()
      return
    }
    const meta = event.ctrlKey ? 0x1000 : 0
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const letter = event.key.toLowerCase()
      const letterCodes: Record<string, number> = { a: 29, c: 31, v: 50, x: 52, z: 54 }
      if (letterCodes[letter]) {
        event.preventDefault()
        void window.api.sendControl(session.id, { type: 'key', keycode: letterCodes[letter], action: 'down', metastate: meta })
        setTimeout(() => void window.api.sendControl(session.id, { type: 'key', keycode: letterCodes[letter], action: 'up', metastate: meta }), 25)
        return
      }
    }
    if (event.altKey || event.metaKey) return
    const mapped = KEY_MAP[event.key]
    if (mapped) {
      event.preventDefault()
      void window.api.sendControl(session.id, { type: 'key', keycode: mapped, action: 'down', metastate: meta })
      setTimeout(() => void window.api.sendControl(session.id, { type: 'key', keycode: mapped, action: 'up', metastate: meta }), 25)
      return
    }
    if (event.key.length === 1) {
      event.preventDefault()
      void window.api.sendControl(session.id, { type: 'injectText', text: event.key })
    }
  }

  return (
    <div
      ref={wrapRef}
      className={`video-wrap ${keyboardEnabled ? 'keyboard' : ''}`}
      tabIndex={0}
      onKeyDown={keyDown}
      data-testid="video-wrap"
    >
      <canvas
        ref={canvasRef}
        className="video-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onContextMenu={(event) => event.preventDefault()}
      />

      {state !== 'live' ? (
        <div className={`video-overlay ${state === 'error' ? 'error' : ''}`}>
          {state === 'error' ? (
            <>
              <CircleAlert size={26} />
              <div className="overlay-title">{t('stage.errorTitle')}</div>
              <div className="overlay-desc">{error || t('stage.errorHint')}</div>
              <button type="button" className="btn soft" onClick={onRetry}>
                {t('stage.reconnect')}
              </button>
            </>
          ) : (
            <>
              <Loader2 size={24} className="spin" />
              <div className="overlay-title">{t('stage.videoStarting')}</div>
              <div className="overlay-desc">
                {session.width > 0 ? `${session.width} × ${session.height}` : ''} · {session.deviceName}
              </div>
            </>
          )}
        </div>
      ) : null}

      {recording ? (
        <div className="record-pill">
          <Radio size={13} className="pulse" />
          {t('stage.recording')}
        </div>
      ) : null}

      {keyboardEnabled ? <div className="keyboard-pill">{t('control.keyboardHint')}</div> : null}
    </div>
  )
})
