import { getLastInputModality } from '@/lib/ui/input-modality'

/** Radix overlays can leave the page unclickable after interrupted pointer flows (e.g. dnd-kit). */
export function restorePointerInteraction() {
  const reset = () => {
    document.body.style.pointerEvents = ''
    document.body.style.removeProperty('overflow')
    document.body.style.removeProperty('touch-action')
    document.body.style.removeProperty('cursor')
    document.body.removeAttribute('data-scroll-locked')
  }

  reset()
  requestAnimationFrame(reset)
}

/**
 * `onCloseAutoFocus` des modales (dialog, sheet, drawer, plein écran).
 * Au clavier, Radix rend le focus au déclencheur (WCAG 2.4.3) ; au toucher/souris on garde
 * le comportement historique (pas de focus restauré). Débloque toujours le pointeur.
 */
export function handleOverlayCloseAutoFocus(event: Event) {
  if (getLastInputModality() !== 'keyboard') {
    event.preventDefault()
  }
  restorePointerInteraction()
}
