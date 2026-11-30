import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useApp } from '../state/store'

export function ToastHost(): React.JSX.Element {
  const { toasts, dismissToast } = useApp()
  return (
    <div className="toast-host" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.kind}`} data-testid="toast">
          <span className="toast-icon">
            {toast.kind === 'success' ? <CheckCircle2 size={18} /> : toast.kind === 'error' ? <AlertCircle size={18} /> : <Info size={18} />}
          </span>
          <div className="toast-copy">
            <div className="toast-title">{toast.message}</div>
            {toast.detail ? <div className="toast-detail">{toast.detail}</div> : null}
          </div>
          <button type="button" className="icon-btn ghost small" onClick={() => dismissToast(toast.id)} aria-label="close">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
