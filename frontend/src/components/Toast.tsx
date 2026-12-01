// React
import { useEffect, useState } from 'react'

// Components
import { Icon } from '@components/Icon'

export type ToastMessage = { id: number; text: string }

const VISIBLE_MS = 5000

// Short notice: never takes the focus, announced by a polite live region that is always in the page,
// hides after 5 s (paused while hovered or focused), and has a close button.
export function Toast({ toast, onClose }: Readonly<{ toast: ToastMessage | null; onClose: () => void }>) {
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (!toast || paused) return
    const timer = setTimeout(onClose, VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast, paused, onClose])

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          className="toast"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <p>{toast.text}</p>
          <button
            type="button"
            className="button button--icon toast__close"
            onClick={onClose}
            aria-label="Cerrar aviso"
          >
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  )
}
