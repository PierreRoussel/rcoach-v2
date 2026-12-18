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
 */
export function preloadInitialRouteChunks<TRoute>(router: RouteChunkRouter<TRoute>): void {
  const matches = router.matchRoutes(router.latestLocation as never)
  for (const match of matches) {
    const route = router.looseRoutesById[match.routeId]
    if (!route) continue
    // Échec réseau : le routeur relancera l'import et affichera son erreur lui-même.
    void router.loadRouteChunk(route)?.catch(() => undefined)
  }
}
