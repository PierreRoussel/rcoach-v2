import { describe, expect, it, vi } from 'vitest'

import {
  preloadInitialRouteChunks,
  waitForPrerenderedRouteChunks,
} from '@/lib/router/preload-initial-route-chunks'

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

  it('se résout quand tous les chunks sont chargés, même si l’un échoue', async () => {
    let finish: () => void = () => {}
    const pending = new Promise<void>((resolve) => {
      finish = resolve
    })
    const loads = [pending, Promise.reject(new Error('chunk 404'))]
    const router = makeRouter(['/a', '/b'], vi.fn((_route: FakeRoute) => loads.shift()))
    const done = vi.fn()

    void preloadInitialRouteChunks(router).then(done)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(done).not.toHaveBeenCalled()

    finish()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(done).toHaveBeenCalledTimes(1)
  })
})

describe('waitForPrerenderedRouteChunks', () => {
  const never = new Promise<void>(() => {})
  // Tests en environnement node : seul `childElementCount` est lu.
  const rootWith = (childElementCount: number) => ({ childElementCount }) as Element

  it('monte React tout de suite sans contenu prérendu', async () => {
    const root = rootWith(0)
    await expect(waitForPrerenderedRouteChunks(root, never, 60_000)).resolves.toBeUndefined()
    await expect(waitForPrerenderedRouteChunks(null, never, 60_000)).resolves.toBeUndefined()
  })

  it('attend les chunks quand la page est prérendue', async () => {
    const root = rootWith(1)
    const done = vi.fn()
    let finish: () => void = () => {}
    const chunks = new Promise<void>((resolve) => {
      finish = resolve
    })

    void waitForPrerenderedRouteChunks(root, chunks, 60_000).then(done)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(done).not.toHaveBeenCalled()

    finish()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('n’attend pas au-delà du délai maximal', async () => {
    vi.useFakeTimers()
    try {
      const root = rootWith(1)
      const done = vi.fn()
      void waitForPrerenderedRouteChunks(root, never, 3_000).then(done)
      await vi.advanceTimersByTimeAsync(2_999)
      expect(done).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(done).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
