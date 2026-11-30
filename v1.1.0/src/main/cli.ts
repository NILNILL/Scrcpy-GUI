import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { CliRunResult } from '@shared/types'
import { getSettings, updateSettings } from './settings'
import type { ResolvedPaths } from './paths'

interface RunningCommand {
  id: string
  child: ChildProcessWithoutNullStreams
  label: string
}

type OutputFn = (payload: { runId: string; stream: 'stdout' | 'stderr' | 'meta'; text: string }) => void
type ExitFn = (payload: { runId: string; code: number | null }) => void

function tokenize(input: string): string[] {
  const tokens: string[] = []
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(input)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3])
  }
  return tokens
}

function truncateForLabel(tokens: string[]): string {
  const label = tokens.join(' ')
  return label.length > 160 ? `${label.slice(0, 157)}...` : label
}

export class CliRunner {
  private runs = new Map<string, RunningCommand>()

  constructor(
    private readonly getPaths: () => ResolvedPaths,
    private readonly onOutput: OutputFn,
    private readonly onExit: ExitFn
  ) {}

  async run(raw: string): Promise<CliRunResult> {
    const command = raw.trim()
    if (!command) return { runId: '', ok: false, error: 'Empty command' }
    if (this.runs.size >= 4) {
      return { runId: '', ok: false, error: 'Too many commands are already running. Stop one first.' }
    }

    const tokens = tokenize(command)
    if (tokens.length === 0) return { runId: '', ok: false, error: 'Empty command' }

    let executable = ''
    let args: string[] = []
    const first = tokens[0].toLowerCase()
    const rest = tokens.slice(1)
    if (first === 'scrcpy' || first === 'scrcpy.exe') {
      executable = this.getPaths().scrcpyExe
      args = rest
    } else if (first === 'adb' || first === 'adb.exe') {
      executable = this.getPaths().adb
      args = rest
    } else if (first.startsWith('-')) {
      executable = this.getPaths().scrcpyExe
      args = tokens
    } else {
      return {
        runId: '',
        ok: false,
        error: 'Only "scrcpy" and "adb" commands are supported in this console. Type "scrcpy --help" for options.'
      }
    }

    // Persist command history (newest first, max 100)
    const settings = getSettings()
    const history = [command, ...settings.cli.history.filter((h) => h !== command)].slice(0, 100)
    updateSettings({ cli: { history } })

    const runId = randomUUID()
    this.onOutput({ runId, stream: 'meta', text: `$ ${command}\n` })

    let child: ChildProcessWithoutNullStreams
    try {
      child = spawn(executable, args, {
        cwd: this.getPaths().scrcpyDir,
        windowsHide: true,
        env: {
          ...process.env,
          PATH: `${path.dirname(this.getPaths().adb)};${process.env.PATH ?? ''}`
        }
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.onOutput({ runId, stream: 'stderr', text: `${message}\n` })
      this.onExit({ runId, code: -1 })
      return { runId, ok: false, error: message }
    }

    this.runs.set(runId, { id: runId, child, label: truncateForLabel(tokens) })

    child.stdout.on('data', (chunk: Buffer) => {
      this.onOutput({ runId, stream: 'stdout', text: chunk.toString('utf8') })
    })
    child.stderr.on('data', (chunk: Buffer) => {
      this.onOutput({ runId, stream: 'stderr', text: chunk.toString('utf8') })
    })
    child.on('error', (error) => {
      this.onOutput({ runId, stream: 'stderr', text: `${error.message}\n` })
    })
    child.on('exit', (code) => {
      this.runs.delete(runId)
      this.onOutput({ runId, stream: 'meta', text: `\n[process exited with code ${code ?? 'null'}]\n` })
      this.onExit({ runId, code })
    })

    return { runId, ok: true }
  }

  kill(runId: string): void {
    const run = this.runs.get(runId)
    if (!run) return
    try {
      run.child.kill()
    } catch {
      /* ignore */
    }
    this.runs.delete(runId)
  }

  killAll(): void {
    for (const run of this.runs.values()) {
      try {
        run.child.kill()
      } catch {
        /* ignore */
      }
    }
    this.runs.clear()
  }
}
