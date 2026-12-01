// React
import type { ReactNode } from 'react'

/** Error shown next to what failed. role="alert" makes screen readers announce it right away. */
export function ErrorBox({ children }: Readonly<{ children: ReactNode }>) {
  // Check if children is empty
  if (!children) return null

  return (
    <div className="alert alert--error" role="alert">
      {children}
    </div>
  )
}

export function Loading({ what }: Readonly<{ what: string }>) {
  return <output className="muted">Cargando {what}…</output>
}
