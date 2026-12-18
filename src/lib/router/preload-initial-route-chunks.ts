/** Sous-ensemble du routeur TanStack utilisé ici (testable sans instancier de routeur). */
export type RouteChunkRouter<TRoute> = {
  latestLocation: { pathname: string }
  matchRoutes: (location: never) => Array<{ routeId: string }>
  looseRoutesById: Record<string, TRoute>
  loadRouteChunk: (route: TRoute) => Promise<void> | undefined
}

/**
 * Premier chargement : TanStack Router n'importe les chunks des routes (`autoCodeSplitting`)
 * qu'après tous les `beforeLoad` (session Nhost, profil, onboarding : plusieurs allers-retours
 * réseau). On lance leur téléchargement tout de suite, en parallèle des gardes ; le routeur
 * réutilise ensuite les mêmes promesses (`_lazyPromise` / `_componentsPromise`).
 *
 * La promesse renvoyée se résout quand tous les chunks sont chargés (ou ont échoué) :
 * elle ne rejette jamais.
 */
export function preloadInitialRouteChunks<TRoute>(router: RouteChunkRouter<TRoute>): Promise<void> {
  const matches = router.matchRoutes(router.latestLocation as never)
  const loads: Array<Promise<unknown>> = []
  for (const match of matches) {
    const route = router.looseRoutesById[match.routeId]
    if (!route) continue
    // Échec réseau : le routeur relancera l'import et affichera son erreur lui-même.
    const load = router.loadRouteChunk(route)
    if (load) loads.push(load.catch(() => undefined))
  }
  return Promise.all(loads).then(() => undefined)
}

/**
 * Page prérendue : `createRoot` remplace le HTML figé dès le premier rendu, et le routeur
 * n'affiche rien tant que les chunks de la route manquent (page vide puis re-rendue :
 * décalage de mise en page et LCP tardif). On attend donc ces chunks, au plus `timeoutMs`,
 * avant de monter React. Sans contenu prérendu, on monte tout de suite.
 */
export function waitForPrerenderedRouteChunks(
  root: Element | null,
  chunks: Promise<void>,
  timeoutMs = 3_000,
): Promise<void> {
  if (!root || root.childElementCount === 0) return Promise.resolve()
  return Promise.race([chunks, new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))])
}
