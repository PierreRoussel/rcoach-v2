import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useOverlayFocus } from '@/hooks/useOverlayFocus'

type RecapScreenShellProps = {
  children: ReactNode
  testId: string
  wear?: boolean
  /** Échap ferme le récap (même action que le bouton « Fermer »). */
  onClose?: () => void
}

/**
 * Conteneur plein écran du récap : rendu dans <body> (hors du layout de l'app et de sa
 * barre de nav) et seul conteneur scrollable — la page en dessous est verrouillée.
 * Focus initial sur le récap, Tab bouclé, Échap pour fermer et focus rendu à la fermeture.
 */
export function RecapScreenShell({
  children,
  testId,
  wear,
  onClose,
}: RecapScreenShellProps) {
  const shellRef = useOverlayFocus<HTMLDivElement>(true, { onEscape: onClose })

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
      ref={shellRef}
      tabIndex={-1}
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
