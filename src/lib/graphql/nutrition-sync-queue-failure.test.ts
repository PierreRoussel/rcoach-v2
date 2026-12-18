import { beforeEach, describe, expect, it, vi } from 'vitest'

const items = vi.hoisted(() => [] as Array<Record<string, unknown>>)
const updates = vi.hoisted(() => [] as Array<[number, Record<string, unknown>]>)
const deleted = vi.hoisted(() => [] as number[])
const graphqlRequest = vi.hoisted(() => vi.fn())
const toastError = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({ toast: { error: toastError } }))
vi.mock('@/lib/db/dexie', () => ({
  db: {
    syncQueue: {
      orderBy: () => ({ toArray: async () => items }),
      where: () => ({ anyOf: () => ({ toArray: async () => items }) }),
      delete: vi.fn(async (id: number) => {
        deleted.push(id)
      }),
      bulkDelete: vi.fn(async (ids: number[]) => {
        deleted.push(...ids)
      }),
      update: vi.fn(async (id: number, changes: Record<string, unknown>) => {
        updates.push([id, changes])
      }),
    },
    nutritionDayCache: { toArray: async () => [] },
    foodsCache: { delete: vi.fn(), put: vi.fn() },
  },
}))
vi.mock('@/lib/graphql/request', () => ({ graphqlRequest }))

import {
  discardFailedNutritionSync,
  flushNutritionSyncQueue,
  isAuthLikeSyncError,
  nextNutritionSyncItemState,
  nutritionSyncFailedMessage,
  resetFailedNutritionSync,
} from '@/lib/graphql/nutrition-sync-queue'
import type { NhostClient } from '@nhost/nhost-js'

const nhost = { getUserSession: () => ({ user: { id: 'u1' } }) } as unknown as NhostClient

function entry(id: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    type: 'delete_meal_entry',
    payload: JSON.stringify({ id: `meal-${id}` }),
    createdAt: `2026-12-18T08:0${id}:00.000Z`,
    attempts: 0,
    userId: 'u1',
    ...extra,
  }
}

beforeEach(() => {
  items.length = 0
  updates.length = 0
  deleted.length = 0
  graphqlRequest.mockReset()
  toastError.mockReset()
})

describe('nextNutritionSyncItemState', () => {
  it('marque en échec une erreur définitive au lieu de la jeter', () => {
    expect(nextNutritionSyncItemState({ attempts: 1 }, new Error('violates check constraint'))).toEqual({
      attempts: 2,
      failed: true,
      lastError: 'violates check constraint',
    })
  })

  it('garde rejouable une session expirée ou une erreur réseau', () => {
    expect(isAuthLikeSyncError(new Error('Unauthorized'))).toBe(true)
    expect(nextNutritionSyncItemState({ attempts: 0 }, new Error('Unauthorized')).failed).toBe(false)
    expect(nextNutritionSyncItemState({ attempts: 0 }, new Error('Failed to fetch')).failed).toBe(false)
  })
})

describe('flushNutritionSyncQueue — échecs définitifs', () => {
  it('conserve l’entrée refusée, la signale et ne la rejoue plus', async () => {
    items.push(entry(1), entry(2, { failed: true }))
    graphqlRequest.mockRejectedValueOnce(new Error('permission denied for table'))

    const result = await flushNutritionSyncQueue(nhost)

    expect(graphqlRequest).toHaveBeenCalledTimes(1)
    expect(deleted).toEqual([])
    expect(updates).toEqual([[1, expect.objectContaining({ failed: true, attempts: 1 })]])
    expect(result.failedCount).toBe(1)
    expect(toastError).toHaveBeenCalledWith(nutritionSyncFailedMessage(1))
  })

  it('ne prévient pas quand tout passe', async () => {
    items.push(entry(1))
    graphqlRequest.mockResolvedValueOnce({})
    const result = await flushNutritionSyncQueue(nhost)
    expect(result).toMatchObject({ syncedCount: 1, failedCount: 0 })
    expect(toastError).not.toHaveBeenCalled()
  })
})

describe('reprise manuelle', () => {
  it('réessayer remet à zéro, ignorer supprime — seulement les échecs de l’utilisateur', async () => {
    items.push(entry(1, { failed: true }), entry(2), entry(3, { failed: true, userId: 'autre' }))

    await resetFailedNutritionSync('u1')
    expect(updates).toEqual([[1, { failed: false, attempts: 0, lastError: null }]])

    await discardFailedNutritionSync('u1')
    expect(deleted).toEqual([1])
  })

  it('accorde le message au nombre', () => {
    expect(nutritionSyncFailedMessage(3)).toMatch(/^3 modifications/)
  })
})
