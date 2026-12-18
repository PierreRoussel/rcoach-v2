/**
 * Éléments atteignables au clavier dans un overlay (focus trap maison, sans dépendance).
 * Un `tabindex="-1"` sort l'élément de la tabulation (ex. fond cliquable d'overlay).
 */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
  '[contenteditable="true"]',
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(',')

/**
 * Cible du focus quand Tab doit boucler dans l'overlay, ou `null` si le navigateur peut
 * avancer normalement (le focus reste dans la liste).
 *
 * - Focus hors de la liste (conteneur lui-même, `<body>`) → premier (ou dernier avec Maj).
 * - Tab sur le dernier → premier ; Maj+Tab sur le premier → dernier.
 */
export function focusTrapTarget<T>(focusables: readonly T[], active: unknown, shiftKey: boolean): T | null {
  if (focusables.length === 0) {
    return null
  }
  const first = focusables[0]!
  const last = focusables[focusables.length - 1]!
  const index = focusables.indexOf(active as T)

  if (index === -1) {
    return shiftKey ? last : first
  }
  if (shiftKey && index === 0) {
    return last
  }
  if (!shiftKey && index === focusables.length - 1) {
    return first
  }
  return null
}
