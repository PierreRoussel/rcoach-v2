type ContainsNode = { contains: (other: never) => boolean }

/**
 * Après un changement de page (SPA), faut-il déplacer le focus sur le contenu principal ?
 *
 * Oui si le focus est perdu (`<body>`, élément démonté) ou resté dans la navigation
 * (lien cliqué hors de `<main>`). Non si la nouvelle page a déjà placé le focus dans
 * `<main>` (champ en autoFocus) ou dans une autre couche ouverte (dialogue portalisé),
 * pour ne pas le voler.
 */
export function shouldFocusMainAfterNavigation({
  activeElement,
  main,
  body,
  activeInOverlay = false,
}: {
  activeElement: unknown
  main: ContainsNode
  body: unknown
  activeInOverlay?: boolean
}): boolean {
  if (activeElement == null || activeElement === body) {
    return true
  }
  if (activeInOverlay) {
    return false
  }
  return !main.contains(activeElement as never)
}

/**
 * Chemin de la page réellement affichée. `location` change dès le début de la
 * navigation, avant le chargement d'une page à la demande : s'y fier ferait viser le
 * `h1` de l'ancienne page (revue F2). `resolvedLocation` ne change qu'une fois la
 * nouvelle page résolue.
 */
export function selectSettledPathname(state: {
  location: { pathname: string }
  resolvedLocation?: { pathname: string } | null
}): string {
  return state.resolvedLocation?.pathname ?? state.location.pathname
}
