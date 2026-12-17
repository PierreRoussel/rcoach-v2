import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import { bindLiveQueryToCache, type CreateLiveQuery } from '@/lib/db/live-query-cache'

function createFakeLiveQuery() {
  const observers: Array<{ next: (value: unknown) => void; error?: (e: unknown) => void }> = []
  const unsubscribe = vi.fn()
  const create: CreateLiveQuery = () => ({
    subscribe: (observer) => {
      observers.push(observer as (typeof observers)[number])
      return { unsubscribe }
    },
  })
  return { create, observers, unsubscribe }
}

describe('bindLiveQueryToCache', () => {
  it('pousse chaque émission dans le cache React Query', () => {
    const queryClient = new QueryClient()
    const fake = createFakeLiveQuery()

    bindLiveQueryToCache(queryClient, ['pending', 'u1'], async () => 0, fake.create)
    fake.observers[0].next(3)
    expect(queryClient.getQueryData(['pending', 'u1'])).toBe(3)

    fake.observers[0].next(0)
    expect(queryClient.getQueryData(['pending', 'u1'])).toBe(0)
  })

  it('garde la dernière valeur en cas d’erreur et se désabonne', () => {
    const queryClient = new QueryClient()
    const fake = createFakeLiveQuery()

    const stop = bindLiveQueryToCache(queryClient, ['pending'], async () => 0, fake.create)
    fake.observers[0].next(2)
    fake.observers[0].error?.(new Error('idb'))
    expect(queryClient.getQueryData(['pending'])).toBe(2)

    stop()
    expect(fake.unsubscribe).toHaveBeenCalledTimes(1)
  })
})
