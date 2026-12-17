/**
 * Dernière modalité d'interaction (clavier ou pointeur), pour adapter la gestion du focus :
 * un utilisateur clavier doit retrouver le focus sur le déclencheur à la fermeture d'une
 * modale (WCAG 2.4.3), sans changer le comportement tactile historique.
 */

export type InputModality = 'keyboard' | 'pointer'

type KeyLike = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }

/** Une frappe de navigation (Tab, Entrée, Échap, flèches…) ; pas les raccourcis Ctrl/Cmd/Alt. */
export function isKeyboardNavigationEvent(event: KeyLike): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false
  }
  return event.key !== 'Shift' && event.key !== 'Control' && event.key !== 'Meta' && event.key !== 'Alt'
}

let lastModality: InputModality = 'pointer'

export function getLastInputModality(): InputModality {
  return lastModality
}

if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      if (isKeyboardNavigationEvent(event)) {
        lastModality = 'keyboard'
      }
    },
    true,
  )
  document.addEventListener(
    'pointerdown',
    () => {
      lastModality = 'pointer'
    },
    true,
  )
}
