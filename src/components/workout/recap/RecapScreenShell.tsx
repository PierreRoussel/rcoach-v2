import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type RecapScreenShellProps = {
  children: ReactNode
  testId: string
  wear?: boolean
}

/**
 * Conteneur plein écran du récap : rendu dans <body> (hors du layout de l'app et de sa
 * barre de nav) et seul conteneur scrollable — la page en dessous est verrouillée.
 */
export function RecapScreenShell({
  children,
  testId,
  wear,
}: RecapScreenShellProps) {
  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prev = [html.style.overflow, body.style.overflow]
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      html.style.overflow = prev[0]
      body.style.overflow = prev[1]
    }
  }, [])

  return createPortal(
    <div
      className='rcp rcp-screen'
      role='dialog'
      aria-modal='true'
      aria-label='Récap de séance'
      data-testid={testId}
      data-wear={wear === undefined ? undefined : wear ? 'true' : 'false'}
    >
      {children}
    </div>,
    document.body,
  )
}
