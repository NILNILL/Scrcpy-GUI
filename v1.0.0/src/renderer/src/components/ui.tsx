import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import iconUrl from '../assets/icon.png'
import { useI18n } from '../i18n'

export function Logo({ size = 28, className = '' }: { size?: number; className?: string }): React.JSX.Element {
  return <img className={`logo ${className}`} src={iconUrl} width={size} height={size} alt="" draggable={false} style={{ width: size, height: size }} />
}

export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }): React.JSX.Element {
  return <span className={`spinner ${className}`} style={{ width: size, height: size }} aria-hidden />
}

export function Toggle({
  checked,
  onChange,
  disabled
}: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`toggle ${checked ? 'on' : ''}`}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    >
      <span className="toggle-knob" />
    </button>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: string; icon?: ReactNode }[]
  onChange: (next: T) => void
}): React.JSX.Element {
  return (
    <div className="segmented" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={`segmented-item ${value === option.value ? 'active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  )
}

export function IconButton({
  label,
  onClick,
  active,
  disabled,
  children,
  className = ''
}: {
  label: string
  onClick?: () => void
  active?: boolean
  disabled?: boolean
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={`icon-btn ${active ? 'active' : ''} ${className}`}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  )
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide = false
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  wide?: boolean
}): React.JSX.Element | null {
  const { t } = useI18n()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const timer = setTimeout(() => {
      const input = panelRef.current?.querySelector<HTMLElement>('input, textarea, select, button')
      input?.focus()
    }, 60)
    return () => {
      document.removeEventListener('keydown', onKey)
      clearTimeout(timer)
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={panelRef}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {description ? <p>{description}</p> : null}
          </div>
          <button type="button" className="icon-btn ghost" onClick={onClose} title={t('common.close')} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>
        {children ? <div className="modal-body">{children}</div> : null}
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>,
    document.body
  )
}

export function Field({
  label,
  hint,
  children,
  className = ''
}: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <div className={`field ${className}`}>
      <div className="field-label">{label}</div>
      {children}
      {hint ? <div className="field-hint">{hint}</div> : null}
    </div>
  )
}

export function SwitchRow({
  title,
  description,
  checked,
  onChange,
  disabled
}: {
  title: string
  description?: string
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <div className={`switch-row ${disabled ? 'disabled' : ''}`}>
      <div className="switch-copy">
        <div className="switch-title">{title}</div>
        {description ? <div className="switch-desc">{description}</div> : null}
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  )
}

export function EmptyArt({ children }: { children?: ReactNode }): React.JSX.Element {
  return (
    <div className="empty-art">
      <div className="empty-ring ring-a" />
      <div className="empty-ring ring-b" />
      <div className="empty-orb">{children}</div>
    </div>
  )
}
