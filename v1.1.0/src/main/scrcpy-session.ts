import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import net from 'node:net'
import { randomInt } from 'node:crypto'
import type { ControlCommand, SessionInfo, VideoChunk, VideoOptions } from '@shared/types'
import { SCRCPY_TARGET_VERSION } from '@shared/types'
import type { AdbClient } from './adb'

const DEVICE_NAME_FIELD_LENGTH = 64
const PACKET_HEADER_SIZE = 12
const PACKET_FLAG_CONFIG = 1n << 62n
const PACKET_FLAG_KEY_FRAME = 1n << 61n
const PACKET_PTS_MASK = PACKET_FLAG_KEY_FRAME - 1n
const SESSION_FLAG = 0x80
const MAX_PACKET_SIZE = 64 * 1024 * 1024

export interface ScrcpySessionOptions {
  id: string
  serial: string
  adb: AdbClient
  serverPath: string
  serverVersion: string
  video: VideoOptions
  deviceName: string
  model?: string
  androidVersion?: string
  battery?: number
  deviceKey?: string
}

class SocketReader {
  private buffer: Buffer = Buffer.alloc(0)
  private error: Error | null = null
  private closed = false
  private waiter: {
    size: number
    resolve: (b: Buffer) => void
    reject: (e: Error) => void
  } | null = null

  constructor(private readonly socket: net.Socket) {
    socket.on('data', (chunk: Buffer) => {
      this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk])
      this.pump()
    })
    socket.on('error', (err) => {
      this.error = err
      this.pump()
    })
    socket.on('close', () => {
      this.closed = true
      this.pump()
    })
  }

  private pump(): void {
    if (!this.waiter) return
    if (this.buffer.length >= this.waiter.size) {
      const waiter = this.waiter
      this.waiter = null
      const out = this.buffer.subarray(0, waiter.size)
      this.buffer = this.buffer.subarray(waiter.size)
      waiter.resolve(Buffer.from(out))
      return
    }
    if (this.error) {
      const waiter = this.waiter
      this.waiter = null
      waiter.reject(this.error)
      return
    }
    if (this.closed) {
      const waiter = this.waiter
      this.waiter = null
      waiter.reject(new Error('Connection closed by scrcpy-server'))
    }
  }

  readExactly(size: number, timeoutMs = 20_000): Promise<Buffer> {
    if (this.waiter) return Promise.reject(new Error('Concurrent read on socket'))
    return new Promise((resolve, reject) => {
      const timer =
        timeoutMs > 0
          ? setTimeout(() => {
              if (this.waiter) {
                this.waiter = null
                reject(new Error('Timed out while reading from the video stream'))
              }
            }, timeoutMs)
          : null
      const wrappedResolve = (b: Buffer) => {
        if (timer) clearTimeout(timer)
        resolve(b)
      }
      const wrappedReject = (e: Error) => {
        if (timer) clearTimeout(timer)
        reject(e)
      }
      this.waiter = { size, resolve: wrappedResolve, reject: wrappedReject }
      this.pump()
    })
  }
}

function padDeviceName(name: string): Buffer {
  const buf = Buffer.alloc(DEVICE_NAME_FIELD_LENGTH, 0)
  Buffer.from(name || 'Android', 'utf8').copy(buf, 0, 0, DEVICE_NAME_FIELD_LENGTH - 1)
  return buf
}

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (address && typeof address === 'object') {
        const port = address.port
        server.close(() => resolve(port))
      } else {
        server.close(() => reject(new Error('Unable to allocate a local port')))
      }
    })
  })
}

function connect(port: number, attempts = 150, delay = 100): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    let remaining = attempts
    const attempt = (): void => {
      remaining -= 1
      const socket = net.createConnection({ host: '127.0.0.1', port })
      socket.setNoDelay(true)
      const onError = (err: Error): void => {
        socket.removeAllListeners()
        socket.destroy()
        if (remaining <= 0) reject(err)
        else setTimeout(attempt, delay)
      }
      socket.once('error', onError)
      socket.once('connect', () => {
        socket.removeListener('error', onError)
        resolve(socket)
      })
    }
    attempt()
  })
}

function normalizeVersion(version: string): string {
  const m = version.match(/(\d+\.\d+\.\d+)/)
  return m ? m[1] : SCRCPY_TARGET_VERSION
}

export class ScrcpySession extends EventEmitter {
  readonly id: string
  info: SessionInfo

  private readonly options: ScrcpySessionOptions
  private readonly scid: number
  private readonly socketName: string
  private port = 0
  private videoSocket: net.Socket | null = null
  private controlSocket: net.Socket | null = null
  private reader: SocketReader | null = null
  private serverProcess: ChildProcessWithoutNullStreams | null = null
  private running = false
  private stopping = false
  private writeChain: Promise<void> = Promise.resolve()
  private controlBuffer: Buffer = Buffer.alloc(0)
  private frameCount = 0
  private lastFrameCount = 0
  private statsTimer: NodeJS.Timeout | null = null
  private readonly startedAt = Date.now()

  constructor(options: ScrcpySessionOptions) {
    super()
    this.options = options
    this.id = options.id
    this.scid = randomInt(1, 0x7fff_ffff)
    this.socketName = `scrcpy_${this.scid.toString(16).padStart(8, '0')}`
    this.info = {
      id: options.id,
      serial: options.serial,
      deviceName: options.deviceName || options.model || options.serial,
      model: options.model,
      androidVersion: options.androidVersion,
      width: 0,
      height: 0,
      status: 'starting',
      startedAt: this.startedAt,
      battery: options.battery,
      deviceKey: options.deviceKey,
      fps: 0
    }
  }

  private log(message: string): void {
    this.emit('log', message)
  }

  private setInfo(patch: Partial<SessionInfo>): void {
    this.info = { ...this.info, ...patch }
    this.emit('state', this.info)
  }

  async start(): Promise<void> {
    const { adb, serial, video } = this.options
    this.running = true
    this.setInfo({ status: 'starting' })

    this.log('Starting adb server')
    const serverOk = await adb.startServer()
    if (!serverOk) this.log('adb start-server reported an error, continuing')

    this.log('Pushing scrcpy-server to the device')
    await adb.push(serial, this.options.serverPath, '/data/local/tmp/scrcpy-server.jar')

    this.port = await findFreePort()
    this.log(`Forwarding tcp:${this.port} -> localabstract:${this.socketName}`)
    await adb.forward(serial, this.port, `localabstract:${this.socketName}`)

    const args = [
      '-s',
      serial,
      'shell',
      'CLASSPATH=/data/local/tmp/scrcpy-server.jar',
      'app_process',
      '/',
      'com.genymobile.scrcpy.Server',
      normalizeVersion(this.options.serverVersion),
      `scid=${this.scid.toString(16).padStart(8, '0')}`,
      'log_level=info',
      'video=true',
      'audio=false',
      'control=true',
      'tunnel_forward=true',
      'send_device_meta=true',
      'send_stream_meta=true',
      'send_frame_meta=true',
      'send_dummy_byte=true',
      'cleanup=true',
      `stay_awake=${video.stayAwake}`,
      `show_touches=${video.showTouches}`,
      `power_on=${video.powerOn}`,
      `clipboard_autosync=${video.clipboardSync}`
    ]
    if (video.maxSize > 0) args.push(`max_size=${video.maxSize}`)
    if (video.bitRate > 0) args.push(`video_bit_rate=${video.bitRate}`)
    if (video.maxFps > 0) args.push(`max_fps=${video.maxFps}`)

    this.log(`Launching scrcpy-server ${normalizeVersion(this.options.serverVersion)}`)
    const child = spawn(adb.adbPath, args, { windowsHide: true })
    this.serverProcess = child
    child.stdout.on('data', (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (line.trim()) this.log(`[server] ${line.trim()}`)
      }
    })
    child.stderr.on('data', (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (line.trim()) this.log(`[server] ${line.trim()}`)
      }
    })
    child.on('error', (err) => {
      this.log(`Server process error: ${err.message}`)
    })
    child.on('exit', (code) => {
      this.log(`Server process exited with code ${code ?? 'null'}`)
      if (this.running && !this.stopping) {
        this.fail(code === 0 ? 'The scrcpy server stopped unexpectedly' : `The scrcpy server exited (code ${code ?? 'unknown'})`)
      }
    })

    this.log('Connecting to the video socket')
    let videoSocket = await connect(this.port)
    let reader = new SocketReader(videoSocket)

    // adb forward accepts the TCP connection even if the device-side server is
    // not listening yet. The server writes one dummy byte as soon as it accepts
    // the video socket, so use it to detect that the server is really ready.
    let ready = false
    for (let attempt = 0; attempt < 100 && this.running; attempt += 1) {
      try {
        await reader.readExactly(1, 1500)
        ready = true
        break
      } catch {
        videoSocket.destroy()
        await new Promise((resolve) => setTimeout(resolve, 150))
        videoSocket = await connect(this.port)
        reader = new SocketReader(videoSocket)
      }
    }
    if (!ready) {
      throw new Error('The scrcpy server did not become ready in time')
    }
    this.videoSocket = videoSocket
    this.reader = reader

    this.log('Connecting to the control socket')
    const controlSocket = await connect(this.port)
    this.controlSocket = controlSocket
    controlSocket.on('error', (err) => {
      if (!this.stopping) this.log(`Control socket error: ${err.message}`)
    })
    controlSocket.on('data', (chunk: Buffer) => this.readDeviceMessages(chunk))

    videoSocket.on('error', (err) => {
      if (!this.stopping) this.log(`Video socket error: ${err.message}`)
    })

    const deviceMeta = await reader.readExactly(DEVICE_NAME_FIELD_LENGTH, 20_000)
    const reportedName = deviceMeta.toString('utf8').replace(/\0.*$/, '').trim()
    if (reportedName) this.setInfo({ deviceName: reportedName })

    const codecIdBuf = await reader.readExactly(4)
    const codecId = codecIdBuf.readUInt32BE(0)
    if (codecId === 0) throw new Error('The device disabled the video stream')
    if (codecId === 1) throw new Error('The device reported a video configuration error')
    const codec = codecIdBuf.toString('ascii')
    if (codec !== 'h264' && codec !== 'h265') {
      throw new Error(`Unsupported video codec reported by the device: ${codec}`)
    }

    const sessionHeader = await reader.readExactly(PACKET_HEADER_SIZE)
    if (!(sessionHeader[0] & SESSION_FLAG)) {
      throw new Error('Unexpected stream header (not a session packet)')
    }
    const width = sessionHeader.readUInt32BE(4)
    const height = sessionHeader.readUInt32BE(8)
    if (!width || !height) throw new Error('Invalid video size reported by the device')

    this.setInfo({ status: 'streaming', width, height, codec, fps: 0 })
    this.emit('codec', codec)
    this.log(`Streaming ${codec} ${width}x${height}`)

    this.statsTimer = setInterval(() => {
      const frames = this.frameCount - this.lastFrameCount
      this.lastFrameCount = this.frameCount
      this.setInfo({ fps: frames })
    }, 1000)

    void this.readLoop(reader)
  }

  private async readLoop(reader: SocketReader): Promise<void> {
    try {
      while (this.running) {
        const header = await reader.readExactly(PACKET_HEADER_SIZE, 0)
        if (header[0] & SESSION_FLAG) {
          const width = header.readUInt32BE(4)
          const height = header.readUInt32BE(8)
          if (width && height) {
            this.setInfo({ width, height })
            this.log(`Video resized to ${width}x${height}`)
          }
          continue
        }
        const ptsFlags = header.readBigUInt64BE(0)
        const size = header.readUInt32BE(8)
        if (!size || size > MAX_PACKET_SIZE) throw new Error(`Invalid video packet size: ${size}`)
        const payload = await reader.readExactly(size, 30_000)
        const isConfig = (ptsFlags & PACKET_FLAG_CONFIG) !== 0n
        const isKey = (ptsFlags & PACKET_FLAG_KEY_FRAME) !== 0n
        const pts = Number(ptsFlags & PACKET_PTS_MASK)
        const chunk: VideoChunk = {
          id: this.id,
          kind: isConfig ? 'config' : isKey ? 'key' : 'delta',
          pts,
          data: new Uint8Array(payload)
        }
        this.frameCount += 1
        this.emit('video', chunk)
      }
    } catch (err) {
      if (this.running && !this.stopping) {
        this.fail(err instanceof Error ? err.message : String(err))
      }
    }
  }

  failWith(message: string): void {
    if (!this.running && this.info.status === 'error') return
    this.running = false
    this.setInfo({ status: 'error', error: message })
    this.cleanup()
  }

  private fail(message: string): void {
    this.failWith(message)
  }

  async stop(): Promise<void> {
    this.stopping = true
    this.running = false
    this.setInfo({ status: 'closed' })
    this.cleanup()
  }

  private readDeviceMessages(chunk: Buffer): void {
    this.controlBuffer = this.controlBuffer.length ? Buffer.concat([this.controlBuffer, chunk]) : chunk
    while (this.controlBuffer.length > 0) {
      const type = this.controlBuffer[0]
      if (type === 0) {
        if (this.controlBuffer.length < 5) return
        const size = this.controlBuffer.readUInt32BE(1)
        if (this.controlBuffer.length < 5 + size) return
        const text = this.controlBuffer.subarray(5, 5 + size).toString('utf8')
        this.controlBuffer = this.controlBuffer.subarray(5 + size)
        this.emit('clipboard', text)
      } else if (type === 1) {
        if (this.controlBuffer.length < 9) return
        this.controlBuffer = this.controlBuffer.subarray(9)
      } else if (type === 2) {
        if (this.controlBuffer.length < 5) return
        const size = this.controlBuffer.readUInt16BE(3)
        if (this.controlBuffer.length < 5 + size) return
        this.controlBuffer = this.controlBuffer.subarray(5 + size)
      } else {
        this.controlBuffer = Buffer.alloc(0)
        return
      }
    }
  }

  private cleanup(): void {
    if (this.statsTimer) {
      clearInterval(this.statsTimer)
      this.statsTimer = null
    }
    try {
      this.videoSocket?.destroy()
      this.controlSocket?.destroy()
    } catch {
      /* ignore */
    }
    this.videoSocket = null
    this.controlSocket = null
    try {
      this.serverProcess?.kill()
    } catch {
      /* ignore */
    }
    this.serverProcess = null
    if (this.port) {
      void this.options.adb.forwardRemove(this.options.serial, this.port)
      this.port = 0
    }
  }

  sendControl(command: ControlCommand): void {
    const socket = this.controlSocket
    if (!socket || socket.destroyed) return
    let payload: Buffer
    try {
      payload = serializeControl(command)
    } catch {
      return
    }
    this.writeChain = this.writeChain.then(
      () =>
        new Promise<void>((resolve) => {
          if (socket.destroyed) return resolve()
          socket.write(payload, () => resolve())
        })
    )
  }

  /** Scroll helper: values are expressed in "wheel units" in the range [-16, 16]. */
  static scrollToI16(value: number): number {
    const clamped = Math.max(-16, Math.min(16, value))
    return Math.round((clamped / 16) * 0x8000)
  }
}

function floatToU16(value: number): number {
  const clamped = Math.max(0, Math.min(1, value))
  return Math.min(0xffff, Math.round(clamped * 0x10000))
}

function writeString(buf: Buffer, offset: number, text: string, maxBytes: number): number {
  let encoded = Buffer.from(text, 'utf8')
  if (encoded.length > maxBytes) {
    encoded = encoded.subarray(0, maxBytes)
    while (encoded.length > 0 && (encoded[encoded.length - 1] & 0xc0) === 0x80) {
      encoded = encoded.subarray(0, encoded.length - 1)
    }
  }
  buf.writeUInt32BE(encoded.length, offset)
  encoded.copy(buf, offset + 4)
  return 4 + encoded.length
}

export function serializeControl(cmd: ControlCommand): Buffer {
  switch (cmd.type) {
    case 'key': {
      const buf = Buffer.alloc(14)
      buf[0] = 0
      buf[1] = cmd.action === 'down' ? 0 : 1
      buf.writeUInt32BE(cmd.keycode >>> 0, 2)
      buf.writeUInt32BE((cmd.repeat ?? 0) >>> 0, 6)
      buf.writeUInt32BE((cmd.metastate ?? 0) >>> 0, 10)
      return buf
    }
    case 'injectText': {
      const text = Buffer.from(cmd.text, 'utf8')
      const buf = Buffer.alloc(5 + text.length)
      buf[0] = 1
      buf.writeUInt32BE(text.length, 1)
      text.copy(buf, 5)
      return buf
    }
    case 'touch': {
      const buf = Buffer.alloc(32)
      buf[0] = 2
      buf[1] = cmd.action
      buf.writeBigUInt64BE(BigInt.asUintN(64, BigInt(cmd.pointerId ?? -1)), 2)
      buf.writeInt32BE(Math.round(cmd.x), 10)
      buf.writeInt32BE(Math.round(cmd.y), 14)
      buf.writeUInt16BE(Math.max(0, Math.min(0xffff, Math.round(cmd.screenWidth))), 18)
      buf.writeUInt16BE(Math.max(0, Math.min(0xffff, Math.round(cmd.screenHeight))), 20)
      buf.writeUInt16BE(floatToU16(cmd.pressure ?? 1), 22)
      buf.writeUInt32BE((cmd.actionButton ?? 0) >>> 0, 24)
      buf.writeUInt32BE((cmd.buttons ?? 0) >>> 0, 28)
      return buf
    }
    case 'scroll': {
      const buf = Buffer.alloc(21)
      buf[0] = 3
      buf.writeInt32BE(Math.round(cmd.x), 1)
      buf.writeInt32BE(Math.round(cmd.y), 5)
      buf.writeUInt16BE(Math.max(0, Math.min(0xffff, Math.round(cmd.screenWidth))), 9)
      buf.writeUInt16BE(Math.max(0, Math.min(0xffff, Math.round(cmd.screenHeight))), 11)
      buf.writeInt16BE(ScrcpySession.scrollToI16(cmd.hscroll), 13)
      buf.writeInt16BE(ScrcpySession.scrollToI16(cmd.vscroll), 15)
      buf.writeUInt32BE((cmd.buttons ?? 0) >>> 0, 17)
      return buf
    }
    case 'backOrScreenOn': {
      const buf = Buffer.alloc(2)
      buf[0] = 4
      buf[1] = cmd.action === 'down' ? 0 : 1
      return buf
    }
    case 'expandNotifications':
      return Buffer.from([5])
    case 'expandSettings':
      return Buffer.from([6])
    case 'collapsePanels':
      return Buffer.from([7])
    case 'getClipboard': {
      const buf = Buffer.alloc(2)
      buf[0] = 8
      buf[1] = cmd.copyKey
      return buf
    }
    case 'setClipboard': {
      const text = Buffer.from(cmd.text, 'utf8').subarray(0, 256 * 1024)
      const buf = Buffer.alloc(14 + text.length)
      buf[0] = 9
      buf.writeBigUInt64BE(BigInt.asUintN(64, BigInt(cmd.sequence)), 1)
      buf[9] = cmd.paste ? 1 : 0
      buf.writeUInt32BE(text.length, 10)
      text.copy(buf, 14)
      return buf
    }
    case 'setDisplayPower': {
      const buf = Buffer.alloc(2)
      buf[0] = 10
      buf[1] = cmd.on ? 1 : 0
      return buf
    }
    case 'rotate':
      return Buffer.from([11])
    case 'openHardKeyboardSettings':
      return Buffer.from([15])
    case 'startApp': {
      const name = Buffer.from(cmd.name, 'utf8').subarray(0, 255)
      const buf = Buffer.alloc(2 + name.length)
      buf[0] = 16
      buf[1] = name.length
      name.copy(buf, 2)
      return buf
    }
    case 'resetVideo':
      return Buffer.from([17])
    default:
      throw new Error('Unknown control command')
  }
}
