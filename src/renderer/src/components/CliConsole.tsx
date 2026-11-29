import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Eraser, Play, Square, Terminal, Trash2 } from 'lucide-react'
import type { CliOutput } from '@shared/types'
import { useApp } from '../state/store'
import { useI18n } from '../i18n'
import type { TranslationKey } from '../i18n'

interface Line {
  id: number
  stream: 'stdout' | 'stderr' | 'meta'
  text: string
}

let lineSeed = 0

const HINTS: { insert: string; description: TranslationKey }[] = [
  { insert: 'scrcpy --max-size=1280', description: 'settings.mirror.maxSize' },
  { insert: 'scrcpy --video-bit-rate=8M', description: 'settings.mirror.bitrate' },
  { insert: 'scrcpy --max-fps=60', description: 'settings.mirror.fps' },
  { insert: 'scrcpy --stay-awake', description: 'settings.mirror.stayAwake' },
  { insert: 'scrcpy --show-touches', description: 'settings.mirror.showTouches' },
  { insert: 'scrcpy --turn-screen-off', description: 'settings.cli.hintScreenOff' },
  { insert: 'scrcpy --no-audio', description: 'settings.cli.hintNoAudio' },
  { insert: 'scrcpy --record=recording.mp4', description: 'settings.cli.hintRecord' },
  { insert: 'scrcpy --version', description: 'settings.cli.hintVersion' },
  { insert: 'scrcpy --help', description: 'settings.cli.hintHelp' },
  { insert: 'adb devices -l', description: 'settings.cli.hintDevices' },
  { insert: 'adb connect 192.168.1.20:5555', description: 'settings.cli.hintConnect' },
  { insert: 'adb reboot', description: 'settings.cli.hintReboot' }
]

export function CliConsole(): React.JSX.Element {
  const { settings, updateSettings } = useApp()
  const { t } = useI18n()
  const [lines, setLines] = useState<Line[]>([])
  const [input, setInput] = useState('')
  const [runningId, setRunningId] = useState<string | null>(null)
  const [history, setHistory] = useState<string[]>(settings.cli.history)
  const [historyIndex, setHistoryIndex] = useState(-1)
  const [hintsOpen, setHintsOpen] = useState(false)
  const [hintIndex, setHintIndex] = useState(0)
  const outputRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const pushLine = useCallback((stream: Line['stream'], text: string) => {
    setLines((prev) => [...prev.slice(-399), { id: ++lineSeed, stream, text }])
  }, [])

  useEffect(() => {
    const unsubscribeOutput = window.api.onCliOutput((payload: CliOutput) => {
      pushLine(payload.stream, payload.text)
    })
    const unsubscribeExit = window.api.onCliExit((payload) => {
      setRunningId((current) => (current === payload.runId ? null : current))
    })
    return () => {
      unsubscribeOutput()
      unsubscribeExit()
    }
  }, [pushLine])

  useEffect(() => {
    const element = outputRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [lines])

  const filteredHints = useMemo(() => {
    const query = input.trim().toLowerCase()
    if (!query) return HINTS
    return HINTS.filter((hint) => hint.insert.toLowerCase().includes(query) || t(hint.description).toLowerCase().includes(query))
  }, [input, t])

  const run = useCallback(async () => {
    const command = input.trim()
    if (!command || runningId) return
    if (command === 'clear' || command === 'cls') {
      setLines([])
      setInput('')
      return
    }
    if (command === 'help') {
      setLines((prev) => [
        ...prev,
        { id: ++lineSeed, stream: 'meta', text: `${t('settings.cli.commands')}:\n${HINTS.map((hint) => `  ${hint.insert.padEnd(34)} ${t(hint.description)}`).join('\n')}\n` }
      ])
      setInput('')
      return
    }
    const result = await window.api.cliRun(command)
    if (!result.ok) {
      pushLine('stderr', `${result.error ?? 'Command failed'}\n`)
      return
    }
    setRunningId(result.runId)
    setHistory((prev) => [command, ...prev.filter((item) => item !== command)].slice(0, 100))
    setHistoryIndex(-1)
    setInput('')
    setHintsOpen(false)
  }, [input, pushLine, runningId, t])

  const stop = useCallback(async () => {
    if (!runningId) return
    await window.api.cliKill(runningId)
    setRunningId(null)
  }, [runningId])

  const clearHistory = useCallback(async () => {
    await window.api.cliClearHistory()
    setHistory([])
    await updateSettings({ cli: { history: [] } })
  }, [updateSettings])

  const completeHint = useCallback(
    (hint: (typeof HINTS)[number]) => {
      setInput(hint.insert)
      setHintsOpen(false)
      inputRef.current?.focus()
    },
    []
  )

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void run()
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      if (filteredHints.length > 0) completeHint(filteredHints[Math.min(hintIndex, filteredHints.length - 1)])
      return
    }
    if (event.key === 'Escape') {
      setHintsOpen(false)
      return
    }
    if (event.key === 'ArrowDown' && hintsOpen && filteredHints.length > 0) {
      event.preventDefault()
      setHintIndex((prev) => (prev + 1) % filteredHints.length)
      return
    }
    if (event.key === 'ArrowUp' && hintsOpen && filteredHints.length > 0) {
      event.preventDefault()
      setHintIndex((prev) => (prev - 1 + filteredHints.length) % filteredHints.length)
      return
    }
    if (event.key === 'ArrowUp' && !hintsOpen && history.length > 0) {
      event.preventDefault()
      const next = Math.min(history.length - 1, historyIndex + 1)
      setHistoryIndex(next)
      setInput(history[next])
      return
    }
    if (event.key === 'ArrowDown' && !hintsOpen && history.length > 0) {
      event.preventDefault()
      const next = historyIndex - 1
      setHistoryIndex(next)
      setInput(next < 0 ? '' : history[next])
    }
  }

  return (
    <div className="cli" data-testid="cli-console">
      <div className="cli-window">
        <div className="cli-window-bar">
          <div className="cli-dots">
            <span className="dot red" />
            <span className="dot yellow" />
            <span className="dot green" />
          </div>
          <div className="cli-title">
            <Terminal size={14} />
            <span>scrcpy · adb</span>
            {runningId ? <span className="cli-status running">{t('settings.cli.running')}</span> : <span className="cli-status">{t('settings.cli.exited')}</span>}
          </div>
          <div className="cli-window-actions">
            <button type="button" className="icon-btn ghost small" onClick={() => setLines([])} title={t('settings.cli.clear')} aria-label={t('settings.cli.clear')}>
              <Eraser size={15} />
            </button>
            <button type="button" className="icon-btn ghost small" onClick={() => void clearHistory()} title={t('settings.cli.history')} aria-label={t('settings.cli.history')}>
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        <div className="cli-output" ref={outputRef} data-testid="cli-output">
          {lines.length === 0 ? (
            <div className="cli-empty">
              <ChevronRight size={15} />
              {t('settings.cli.empty')}
            </div>
          ) : (
            lines.map((line) => (
              <pre key={line.id} className={`cli-line ${line.stream}`}>
                {line.text}
              </pre>
            ))
          )}
        </div>

        <div className="cli-hint-wrap">
          {hintsOpen && filteredHints.length > 0 ? (
            <div className="cli-hints" data-testid="cli-hints">
              {filteredHints.slice(0, 7).map((hint, index) => (
                <button
                  key={hint.insert}
                  type="button"
                  className={`cli-hint ${index === hintIndex ? 'active' : ''}`}
                  onMouseEnter={() => setHintIndex(index)}
                  onClick={() => completeHint(hint)}
                >
                  <span className="hint-cmd">{hint.insert}</span>
                  <span className="hint-desc">{t(hint.description)}</span>
                </button>
              ))}
              <div className="cli-hint-foot">
                <kbd>Tab</kbd> {t('settings.cli.insert')} · <kbd>Esc</kbd> {t('common.close')}
              </div>
            </div>
          ) : null}
        </div>

        <div className="cli-input-row">
          <span className="cli-prompt">$</span>
          <input
            ref={inputRef}
            className="cli-input"
            value={input}
            placeholder={t('settings.cli.placeholder')}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(event) => {
              setInput(event.target.value)
              setHintsOpen(true)
              setHintIndex(0)
            }}
            onFocus={() => setHintsOpen(true)}
            onBlur={() => setTimeout(() => setHintsOpen(false), 140)}
            onKeyDown={onKeyDown}
            data-testid="cli-input"
          />
          {runningId ? (
            <button type="button" className="btn danger small" onClick={() => void stop()} data-testid="cli-stop">
              <Square size={14} />
              {t('settings.cli.stop')}
            </button>
          ) : (
            <button type="button" className="btn primary small" onClick={() => void run()} disabled={!input.trim()} data-testid="cli-run">
              <Play size={14} />
              {t('settings.cli.run')}
            </button>
          )}
        </div>
      </div>

      <div className="cli-quick">
        <div className="cli-quick-head">
          <span>{t('settings.cli.commands')}</span>
          <span className="muted">{t('settings.cli.supported')}</span>
        </div>
        <div className="cli-chips">
          {HINTS.slice(0, 8).map((hint) => (
            <button
              key={hint.insert}
              type="button"
              className="cli-chip"
              onClick={() => {
                setInput(hint.insert)
                inputRef.current?.focus()
                setHintsOpen(true)
              }}
            >
              {hint.insert}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
