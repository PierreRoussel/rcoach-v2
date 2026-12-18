/**
 * Déplacement d'une ligne d'un cran (boutons « Monter » / « Descendre ») :
 * alternative clavier et tactile au glisser-déposer. `null` en bout de liste.
 */
export function moveTargetIndex(index: number, direction: -1 | 1, length: number): number | null {
  const target = index + direction
  if (index < 0 || index >= length || target < 0 || target >= length) return null
  return target
}

/** Annonce lecteur d'écran après un déplacement. */
export function reorderAnnouncement(name: string, position: number, total: number): string {
  return `${name} : position ${position} sur ${total}`
}
