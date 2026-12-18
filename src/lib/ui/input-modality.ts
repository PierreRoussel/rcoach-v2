/**
 * Dernière modalité d'interaction (clavier ou pointeur), pour adapter la gestion du focus :
 * un utilisateur clavier doit retrouver le focus sur le déclencheur à la fermeture d'une
 * modale (WCAG 2.4.3), sans changer le comportement tactile historique.
 */

export type InputModality = 'keyboard' | 'pointer'

type KeyLike = {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  isComposing?: boolean
  keyCode?: number
}

/** Touches de navigation au clavier (WCAG 2.1.1) : les seules qui comptent. */
const NAVIGATION_KEYS = new Set([
  'Tab',
  'Enter',
  ' ',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
])

/**
 * Une frappe de navigation (Tab, Entrée, Échap, flèches…), pas la saisie de texte ni
 * les raccourcis Ctrl/Cmd/Alt. Le clavier virtuel Android (Gboard) envoie
 * `Unidentified` / keyCode 229 pendant la composition : compté comme navigation, il
 * faisait rendre le focus au champ déclencheur à la fermeture d'une modale par le
 * bouton retour, ce qui rouvrait le clavier (revue F3).
 */
export function isKeyboardNavigationEvent(event: KeyLike): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return false
  }
  if (event.isComposing || event.keyCode === 229) {
    return false
  }
  return NAVIGATION_KEYS.has(event.key)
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
