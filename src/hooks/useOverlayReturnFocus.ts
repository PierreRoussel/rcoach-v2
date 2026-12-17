import { useRef } from 'react'

import { getLastInputModality } from '@/lib/ui/input-modality'
import { restorePointerInteraction } from '@/lib/ui/restore-pointer-interaction'

type AutoFocusHandler = (event: Event) => void

/**
 * Retour du focus des modales Radix (dialog, sheet, drawer, plein écran).
 *
 * Radix ne rend le focus qu'à un `DialogTrigger` ; nos modales sont presque toutes
 * contrôlées (`open`), donc le focus tombait sur `<body>`. On mémorise l'élément actif à
 * l'ouverture et on le refocalise à la fermeture **au clavier** (WCAG 2.4.3) ; au toucher,
 * comportement historique (pas de focus, pas de clavier virtuel rouvert).
 */
export function useOverlayReturnFocus({
  onOpenAutoFocus,
  onCloseAutoFocus,
}: {
  onOpenAutoFocus?: AutoFocusHandler
  onCloseAutoFocus?: AutoFocusHandler
} = {}) {
  const returnTargetRef = useRef<HTMLElement | null>(null)

  return {
    onOpenAutoFocus(event: Event) {
      const active = document.activeElement
      returnTargetRef.current =
        active instanceof HTMLElement && active !== document.body ? active : null
      onOpenAutoFocus?.(event)
    },
    onCloseAutoFocus(event: Event) {
      onCloseAutoFocus?.(event)
      event.preventDefault()
      restorePointerInteraction()
      const target = returnTargetRef.current
      returnTargetRef.current = null
      if (target?.isConnected && getLastInputModality() === 'keyboard') {
        target.focus({ preventScroll: true })
      }
    },
  }
}
