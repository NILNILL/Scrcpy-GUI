import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

const isDev = !app.isPackaged

function resourceScrcpyDir(): string {
  if (isDev) {
    return path.join(app.getAppPath(), 'scrcpy-win64-v5.0.1')
  }
  return path.join(process.resourcesPath, 'scrcpy')
}

/**
 * The scrcpy distribution used by the app.
 *
 * Compatibility plan: a user may drop a newer scrcpy folder named "scrcpy"
 * next to Scrcpy-GUI.exe (portable update), or point to a custom folder in the
 * settings. We always prefer the folder that actually contains scrcpy.exe and
 * adb.exe, then fall back to the copy bundled with the installer.
 */
export function resolveScrcpyDir(override?: string): string {
  const candidates: string[] = []
  if (override && override.trim()) candidates.push(override.trim())

  try {
    const exeDir = path.dirname(app.getPath('exe'))
    candidates.push(path.join(exeDir, 'scrcpy'))
    candidates.push(path.join(exeDir, 'scrcpy-win64-v5.0.1'))
  } catch {
    /* app not ready */
  }

  candidates.push(resourceScrcpyDir())

  for (const dir of candidates) {
    if (hasBinary(dir, 'scrcpy.exe') && hasBinary(dir, 'adb.exe')) return dir
  }
  return resourceScrcpyDir()
}

export function hasBinary(dir: string, file: string): boolean {
  try {
    return fs.statSync(path.join(dir, file)).isFile()
  } catch {
    return false
  }
}

export interface ResolvedPaths {
  scrcpyDir: string
  scrcpyExe: string
  adb: string
  serverPath: string
  userData: string
  logsDir: string
  screenshotsDir: string
}

export function resolvePaths(settings: { paths: { adb: string; scrcpyDir: string } }): ResolvedPaths {
  const scrcpyDir = resolveScrcpyDir(settings.paths.scrcpyDir)
  const adbOverride = settings.paths.adb.trim()
  const adb = adbOverride && hasBinary(path.dirname(adbOverride), path.basename(adbOverride)) ? adbOverride : path.join(scrcpyDir, 'adb.exe')

  const userData = app.getPath('userData')
  const logsDir = path.join(userData, 'logs')
  const screenshotsDir = path.join(app.getPath('pictures'), 'Scrcpy-GUI')
  return {
    scrcpyDir,
    scrcpyExe: path.join(scrcpyDir, 'scrcpy.exe'),
    adb,
    serverPath: path.join(scrcpyDir, 'scrcpy-server'),
    userData,
    logsDir,
    screenshotsDir
  }
}
