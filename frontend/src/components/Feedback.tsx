import type { ReactNode } from 'react'

/** Error shown next to what failed. role="alert" makes screen readers announce it right away. */
export function ErrorBox({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <div className="alert alert--error" role="alert">
      {children}
    </div>
  )
}

export function Loading({ what }: { what: string }) {
  return (
    <p className="muted" role="status">
      Cargando {what}…
    </p>
  )
}
