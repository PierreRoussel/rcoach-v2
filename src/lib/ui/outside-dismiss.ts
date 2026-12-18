/** Couche modale (Radix/vaul ou overlay maison `role="dialog"`). */
const LAYER_SELECTOR = '[role="dialog"], [role="alertdialog"]'

type OutsideTarget = {
  isConnected?: boolean
  closest?: (selector: string) => unknown
}

type OutsideEvent = {
  target: EventTarget | OutsideTarget | null
  defaultPrevented: boolean
  preventDefault: () => void
}

/**
 * Vrai si le pointeur « extérieur » vient en réalité d'une autre couche modale : un élément
 * d'une couche du dessus (ex. bouton « Retour » d'une recherche plein écran), ou un élément
 * retiré du DOM pendant le clic (la couche du dessus s'est démontée avant que Radix ne
 * traite l'appui différé au `click`).
 */
export function isPointerDownFromOtherLayer(target: OutsideEvent['target']): boolean {
  if (target == null || typeof target !== 'object') return false
  const node = target as OutsideTarget
  if (node.isConnected === false) return true
  return typeof node.closest === 'function' && node.closest(LAYER_SELECTOR) != null
}

/**
 * `onPointerDownOutside` des modales Radix : un appui dans une couche du dessus ne ferme
 * jamais la couche du dessous (modales sœurs, ex. recherche ouverte depuis la saisie IA).
 *
 * Radix diffère l'appui extérieur au `click` ; si ce clic ferme la couche du dessus de façon
 * synchrone, Radix voit la couche du dessous comme active et la fermait aussi.
 */
export function guardOutsideDismiss<E extends OutsideEvent>(handler?: (event: E) => void) {
  return (event: E) => {
    handler?.(event)
    if (!event.defaultPrevented && isPointerDownFromOtherLayer(event.target)) {
      event.preventDefault()
    }
  }
}
