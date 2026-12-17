import { useEffect, useRef, type RefObject } from 'react'

import { FOCUSABLE_SELECTOR, focusTrapTarget } from '@/lib/ui/focus-trap'
import { getLastInputModality } from '@/lib/ui/input-modality'

type UseOverlayFocusOptions = {
  /** Appelé sur Échap. `undefined` = Échap désactivé (ex. carrousel avant la dernière étape). */
  onEscape?: () => void
  /** Élément focalisé à l'ouverture (CTA principal). Par défaut : le conteneur (`tabIndex={-1}`). */
  initialFocusRef?: RefObject<HTMLElement | null>
}

function isVisible(element: HTMLElement): boolean {
  return element.getClientRects().length > 0
}

/**
 * Gestion clavier des overlays plein écran maison (`role="dialog" aria-modal`) :
 * focus initial, Tab bouclé dans l'overlay, Échap, puis (au clavier) restitution du focus à
 * l'élément qui avait le focus avant l'ouverture (WCAG 2.4.3).
 *
 * Le conteneur renvoyé doit recevoir `ref` et `tabIndex={-1}`. Tant que le focus est dans
 * une autre couche (tiroir Radix/vaul ouvert par-dessus), Tab et Échap lui sont laissés.
 */
export function useOverlayFocus<T extends HTMLElement = HTMLDivElement>(
  open: boolean,
  { onEscape, initialFocusRef }: UseOverlayFocusOptions = {},
): RefObject<T | null> {
  const containerRef = useRef<T | null>(null)
  const onEscapeRef = useRef(onEscape)

  useEffect(() => {
    onEscapeRef.current = onEscape
  }, [onEscape])

  useEffect(() => {
    if (!open) {
      return
    }

    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null

    const frame = window.requestAnimationFrame(() => {
      const target = initialFocusRef?.current ?? containerRef.current
      target?.focus({ preventScroll: true })
    })

    function ownsFocus(container: HTMLElement): boolean {
      const active = document.activeElement
      return active == null || active === document.body || container.contains(active)
    }

    function handleKeyDown(event: KeyboardEvent) {
      const container = containerRef.current
      if (!container || event.defaultPrevented || !ownsFocus(container)) {
        return
      }

      if (event.key === 'Escape') {
        const handler = onEscapeRef.current
        if (handler) {
          event.preventDefault()
          handler()
        }
        return
      }

      if (event.key !== 'Tab') {
        return
      }

      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter(isVisible)
      const target = focusTrapTarget(focusables, document.activeElement, event.shiftKey)
      if (target) {
        event.preventDefault()
        target.focus()
      } else if (focusables.length === 0) {
        event.preventDefault()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      // Au clavier seulement, comme les modales Radix (évite d'ouvrir le clavier virtuel
      // en refocalisant un champ après une interaction tactile).
      if (previous?.isConnected && getLastInputModality() === 'keyboard') {
        previous.focus({ preventScroll: true })
      }
    }
  }, [open, initialFocusRef])

  return containerRef
}
