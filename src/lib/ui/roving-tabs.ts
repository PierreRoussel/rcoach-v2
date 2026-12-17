/**
 * Navigation clavier d'un `tablist` (WAI-ARIA) : ←/→ voisin (bouclé), Début/Fin.
 * Renvoie l'index à activer, ou null si la touche ne concerne pas les onglets.
 */
export function nextTabIndex(key: string, index: number, count: number): number | null {
  if (count <= 0) return null
  switch (key) {
    case 'ArrowRight':
      return (index + 1) % count
    case 'ArrowLeft':
      return (index - 1 + count) % count
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}
