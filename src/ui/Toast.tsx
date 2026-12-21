import { useUi } from '../lib/ui'

export function ToastHost() {
  const toast = useUi((s) => s.toast)
  return (
    <div className="toast-host" aria-live="polite" aria-atomic="true">
      {toast ? (
        <div key={toast.id} className="toast" role="status">
          {toast.message}
        </div>
      ) : null}
    </div>
  )
}
