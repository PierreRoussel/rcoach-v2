import { describe, expect, it, vi } from 'vitest'

const items = vi.hoisted(() => [
  {
    id: 1,
    type: 'delete_meal_entry',
    payload: JSON.stringify({ id: 'meal-of-A' }),
    createdAt: '2026-12-16T08:00:00.000Z',
    attempts: 0,
    userId: 'userA',
  },
  {
    id: 2,
    type: 'delete_meal_entry',
    payload: JSON.stringify({ id: 'meal-of-B' }),
    createdAt: '2026-12-16T09:00:00.000Z',
    attempts: 0,
    userId: 'userB',
  },
])
const graphqlRequest = vi.hoisted(() => vi.fn(async () => ({})))
const added = vi.hoisted(() => [] as unknown[])

vi.mock('@/lib/db/dexie', () => ({
  db: {
    syncQueue: {
      orderBy: () => ({ toArray: async () => items }),
      delete: vi.fn(async () => undefined),
      update: vi.fn(async () => undefined),
      add: vi.fn(async (item: unknown) => {
        added.push(item)
      }),
    },
    nutritionDayCache: { toArray: async () => [] },
    foodsCache: { delete: vi.fn(), put: vi.fn() },
  },
}))
vi.mock('@/lib/graphql/request', () => ({ graphqlRequest }))

import {
  flushNutritionSyncQueue,
  syncMealEntryDelete,
} from '@/lib/graphql/nutrition-sync-queue'
import type { NhostClient } from '@nhost/nhost-js'

const nhostB = { getUserSession: () => ({ user: { id: 'userB' } }) } as unknown as NhostClient

describe('file nutrition — cloisonnement par utilisateur', () => {
  it('ne rejoue que les mutations de l’utilisateur connecté', async () => {
    await flushNutritionSyncQueue(nhostB)
    expect(graphqlRequest).toHaveBeenCalledTimes(1)
    expect(graphqlRequest.mock.calls[0]).toEqual([nhostB, expect.anything(), { id: 'meal-of-B' }])
  })

  it('marque les nouvelles entrées avec leur propriétaire', async () => {
    await syncMealEntryDelete(nhostB, 'meal-x')
    expect(added[0]).toMatchObject({ type: 'delete_meal_entry', userId: 'userB' })
  })
})
