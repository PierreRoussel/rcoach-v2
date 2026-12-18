/**
 * Onglets glissables : panneaux à monter. L'onglet actif l'est toujours ; ses voisins (pour un
 * glissement fluide) seulement une fois que l'utilisateur interagit avec les onglets — sinon
 * l'Historique monte aussi Catalogue et Stats (graphiques, silhouette, toutes les séances)
 * dès l'ouverture, et leurs requêtes passent avant celles de l'écran affiché.
 */
export function expandMountedIndices(
  indices: ReadonlySet<number>,
  centerIndex: number,
  slideCount: number,
  withNeighbors: boolean,
): Set<number> {
  const next = new Set(indices)
  const radius = withNeighbors ? 1 : 0
  const start = Math.max(0, centerIndex - radius)
  const end = Math.min(slideCount - 1, centerIndex + radius)

  for (let index = start; index <= end; index += 1) {
    next.add(index)
  }

  return next
}

export function setsAreEqual(left: ReadonlySet<number>, right: ReadonlySet<number>): boolean {
  if (left.size !== right.size) {
    return false
  }

  for (const value of left) {
    if (!right.has(value)) {
      return false
    }
  }

  return true
}
