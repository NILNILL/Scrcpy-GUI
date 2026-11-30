import { execFile } from 'node:child_process'
import type { DeviceInfo, DeviceState } from '@shared/types'

export interface ExecResult {
  stdout: string
  stderr: string
  code: number
}

export interface DeviceDetails {
  model?: string
  brand?: string
  androidVersion?: string
  sdk?: number
  resolution?: { width: number; height: number }
  battery?: number
  product?: string
  serialno?: string
  androidId?: string
}

const ADB_TIMEOUT = 12_000

export class AdbClient {
  constructor(public adbPath: string) {}

  private exec(args: string[], timeout = ADB_TIMEOUT): Promise<ExecResult> {
    return new Promise((resolve) => {
      execFile(
        this.adbPath,
        args,
        { timeout, windowsHide: true, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' },
        (error, stdout, stderr) => {
          const code = error && typeof (error as NodeJS.ErrnoException).code === 'number' ? ((error as unknown as { code: number }).code ?? 1) : error ? 1 : 0
          resolve({ stdout: stdout ?? '', stderr: stderr ?? (error ? String(error.message) : ''), code })
        }
      )
    })
  }

  async execOut(args: string[], timeout = 20_000): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      execFile(
        this.adbPath,
        args,
        { timeout, windowsHide: true, maxBuffer: 40 * 1024 * 1024, encoding: 'buffer' },
        (error, stdout) => {
          if (error) reject(error)
          else resolve(stdout as Buffer)
        }
      )
    })
  }

  async version(): Promise<string | null> {
    const res = await this.exec(['version'], 8000)
    if (res.code !== 0) return null
    const line = res.stdout.split(/\r?\n/).find((l) => l.trim().length > 0)
    return line ? line.trim() : null
  }

  async startServer(): Promise<boolean> {
    const res = await this.exec(['start-server'], 20_000)
    return res.code === 0
  }

  async killServer(): Promise<void> {
    await this.exec(['kill-server'], 8000)
  }

  async listDevices(withProps = true): Promise<DeviceInfo[]> {
    const res = await this.exec(withProps ? ['devices', '-l'] : ['devices'], 12_000)
    if (res.code !== 0) {
      throw new Error(res.stderr.trim() || 'adb devices failed')
    }
    const devices: DeviceInfo[] = []
    const lines = res.stdout.split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('List of devices') || trimmed.startsWith('*')) continue
      const parts = trimmed.split(/\s+/)
      if (parts.length < 2) continue
      const serial = parts[0]
      const stateText = parts[1]
      const state: DeviceState =
        stateText === 'device' ? 'device' : stateText === 'unauthorized' ? 'unauthorized' : stateText === 'offline' ? 'offline' : 'unknown'
      const props = new Map<string, string>()
      for (const token of parts.slice(2)) {
        const idx = token.indexOf(':')
        if (idx > 0) props.set(token.slice(0, idx), token.slice(idx + 1))
      }
      devices.push({
        serial,
        state,
        connection: serial.includes(':') ? 'tcpip' : 'usb',
        model: props.get('model')?.replace(/_/g, ' '),
        product: props.get('product'),
        ip: serial.includes(':') ? serial.split(':')[0] : undefined
      })
    }
    return devices
  }

  async getDetails(serial: string): Promise<DeviceDetails> {
    const cmd =
      'getprop ro.product.model; getprop ro.product.brand; getprop ro.build.version.release; ' +
      'getprop ro.build.version.sdk; wm size; dumpsys battery | grep -m1 level; ' +
      'echo __SC_SERIAL__; getprop ro.serialno; echo __SC_ANDROID_ID__; settings get secure android_id'
    const res = await this.exec(['-s', serial, 'shell', cmd], 15_000)
    if (res.code !== 0) return {}
    const lines = res.stdout.split(/\r?\n/).map((l) => l.trim())
    const [model, brand, androidVersion, sdkRaw] = lines
    const details: DeviceDetails = {
      model: model || undefined,
      brand: brand || undefined,
      androidVersion: androidVersion || undefined,
      sdk: Number.parseInt(sdkRaw, 10) || undefined
    }
    const sizeLine = lines.find((l) => /^(Physical|Override) size:/i.test(l))
    if (sizeLine) {
      const match = sizeLine.match(/(\d+)\s*x\s*(\d+)/)
      if (match) details.resolution = { width: Number(match[1]), height: Number(match[2]) }
    }
    const batteryLine = lines.find((l) => /^level:/i.test(l))
    if (batteryLine) {
      const level = Number.parseInt(batteryLine.split(':')[1] ?? '', 10)
      if (Number.isFinite(level)) details.battery = level
    }
    const serialIndex = lines.indexOf('__SC_SERIAL__')
    if (serialIndex >= 0) {
      const value = lines[serialIndex + 1]
      if (value && value !== 'unknown' && value !== 'null') details.serialno = value
    }
    const androidIdIndex = lines.indexOf('__SC_ANDROID_ID__')
    if (androidIdIndex >= 0) {
      const value = lines[androidIdIndex + 1]
      if (value && value !== 'null' && value !== 'unknown') details.androidId = value
    }
    return details
  }

  async push(serial: string, local: string, remote: string): Promise<void> {
    const res = await this.exec(['-s', serial, 'push', local, remote], 120_000)
    if (res.code !== 0) throw new Error(res.stderr.trim() || 'adb push failed')
  }

  async forward(serial: string, port: number, remote: string): Promise<void> {
    const res = await this.exec(['-s', serial, 'forward', `tcp:${port}`, remote], 15_000)
    if (res.code !== 0) throw new Error(res.stderr.trim() || 'adb forward failed')
  }

  async forwardRemove(serial: string, port: number): Promise<void> {
    await this.exec(['-s', serial, 'forward', '--remove', `tcp:${port}`], 8000)
  }

  async connectTcp(address: string): Promise<ExecResult> {
    return this.exec(['connect', address], 20_000)
  }

  async disconnectTcp(address: string): Promise<ExecResult> {
    return this.exec(['disconnect', address], 12_000)
  }

  async screencap(serial: string): Promise<Buffer> {
    return this.execOut(['-s', serial, 'exec-out', 'screencap', '-p'], 25_000)
  }

  async shell(serial: string, command: string): Promise<ExecResult> {
    return this.exec(['-s', serial, 'shell', command], 20_000)
  }
}
