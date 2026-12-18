import { describe, expect, it, vi } from 'vitest'

import { preloadInitialRouteChunks } from '@/lib/router/preload-initial-route-chunks'

type FakeRoute = { id: string }

function makeRouter(
  routeIds: string[],
  loadRouteChunk = vi.fn((_route: FakeRoute): Promise<void> | undefined => Promise.resolve()),
) {
  const routes = Object.fromEntries(routeIds.map((id) => [id, { id }]))
  return {
    latestLocation: { pathname: '/app/diet' },
    matchRoutes: vi.fn(() => [...routeIds, '/absent'].map((routeId) => ({ routeId }))),
    looseRoutesById: routes,
    loadRouteChunk,
  }
}

describe('preloadInitialRouteChunks', () => {
  it('lance le chargement du chunk de chaque route correspondant à l’URL initiale', () => {
    const router = makeRouter(['__root__', '/app', '/app/diet/'])

    preloadInitialRouteChunks(router)

    expect(router.matchRoutes).toHaveBeenCalledWith(router.latestLocation)
    expect(router.loadRouteChunk.mock.calls.map(([route]) => route.id)).toEqual([
      '__root__',
      '/app',
      '/app/diet/',
    ])
  })

  it('n’émet pas de rejet non géré si un chunk échoue (le routeur réessaiera)', async () => {
    const failing = vi.fn((_route: FakeRoute): Promise<void> | undefined => Promise.reject(new Error('chunk 404')))
    const router = makeRouter(['/app'], failing)
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)

    preloadInitialRouteChunks(router)
    await new Promise((resolve) => setTimeout(resolve, 0))

    process.off('unhandledRejection', unhandled)
    expect(failing).toHaveBeenCalledTimes(1)
    expect(unhandled).not.toHaveBeenCalled()
  })

  it('tolère une route sans chunk à charger (loadRouteChunk renvoie undefined)', () => {
    const router = makeRouter(['/app'], vi.fn((_route: FakeRoute) => undefined))
    expect(() => preloadInitialRouteChunks(router)).not.toThrow()
  })
})
