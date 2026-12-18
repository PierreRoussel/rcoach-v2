import { toast } from 'sonner'

import { db, type SyncQueueItem } from '@/lib/db/dexie'
import {
  DELETE_MEAL_LOG_ENTRY,
  INSERT_FOOD,
  INSERT_MEAL_LOG_ENTRY,
  UPDATE_MEAL_LOG_ENTRY,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { isUnrecoverableNutritionSyncError } from '@/lib/graphql/nutrition-mutation-policy'
import { nutritionDayCacheId } from '@/lib/nutrition/nutrition-day-cache-id'
import {
  buildLocalFood,
  cacheFood,
  isLocalFoodId,
  toLocalFoodId,
  stripLocalFoodId,
} from '@/lib/nutrition/offline-food'
import type { Food } from '@/lib/nutrition/types'
import type { NhostClient } from '@nhost/nhost-js'
import { isSyncItemOwnedBy, resolveSyncQueueUserId } from '@/lib/graphql/sync-queue-owner'

export type NutritionFlushResult = {
  syncedCount: number
  affectedDates: string[]
  /** Entrées passées en échec définitif pendant ce passage (gardées, signalées). */
  failedCount: number
}

/** Session expirée ou jeton refusé : l'entrée reste rejouable après reconnexion. */
export function isAuthLikeSyncError(error: unknown) {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase()
  return (
    message.includes('not authenticated') ||
    message.includes('unauthorized') ||
    message.includes('jwt')
  )
}

/**
 * Nouvel état d'une mutation nutrition après un échec d'envoi. Une erreur
 * définitive ne supprime plus l'entrée : elle passe en `failed` (plus de rejeu
 * automatique) et l'utilisateur choisit de la réessayer ou de l'ignorer.
 */
export function nextNutritionSyncItemState(
  item: Pick<SyncQueueItem, 'attempts'>,
  error: unknown,
): Pick<SyncQueueItem, 'attempts' | 'failed' | 'lastError'> {
  const message = error instanceof Error ? error.message : String(error)
  const failed = !isAuthLikeSyncError(error) && isUnrecoverableNutritionSyncError(error)
  return { attempts: item.attempts + 1, failed, lastError: message.slice(0, 300) }
}

export function nutritionSyncFailedMessage(count: number) {
  return count > 1
    ? `${count} modifications du journal n’ont pas pu être enregistrées. Retrouvez-les sur l’onglet Diète pour réessayer ou les ignorer.`
    : 'Une modification du journal n’a pas pu être enregistrée. Retrouvez-la sur l’onglet Diète pour réessayer ou l’ignorer.'
}

/** Relance manuelle des mutations nutrition en échec de l'utilisateur courant. */
export async function resetFailedNutritionSync(userId: string | null) {
  const failed = await listFailedNutritionSyncItems(userId)
  await Promise.all(
    failed.map((item) =>
      item.id != null
        ? db.syncQueue.update(item.id, { failed: false, attempts: 0, lastError: null })
        : Promise.resolve(),
    ),
  )
}

/** Abandon explicite des mutations nutrition en échec de l'utilisateur courant. */
export async function discardFailedNutritionSync(userId: string | null) {
  const failed = await listFailedNutritionSyncItems(userId)
  await db.syncQueue.bulkDelete(failed.flatMap((item) => (item.id != null ? [item.id] : [])))
}

export type NutritionSyncSummary = { pending: number; failed: number }

/**
 * Mutations nutrition en file pour `userId` : en attente (rejouées automatiquement)
 * et en échec définitif (à réessayer ou ignorer). Lecture par l'index `type`.
 */
export async function summarizeNutritionSync(userId: string | null): Promise<NutritionSyncSummary> {
  const items = (await db.syncQueue.where('type').anyOf([...NUTRITION_SYNC_QUEUE_TYPES]).toArray()).filter(
    (item) => isSyncItemOwnedBy(item, userId),
  )
  const failed = items.filter((item) => item.failed).length
  return { pending: items.length - failed, failed }
}

async function listFailedNutritionSyncItems(userId: string | null) {
  return (await db.syncQueue.where('type').anyOf([...NUTRITION_SYNC_QUEUE_TYPES]).toArray()).filter(
    (item) => item.failed && isSyncItemOwnedBy(item, userId),
  )
}

export const NUTRITION_SYNC_QUEUE_TYPES = [
  'insert_meal_entry',
  'update_meal_entry',
  'delete_meal_entry',
  'upsert_food',
] as const satisfies ReadonlyArray<SyncQueueItem['type']>

async function markNutritionSyncError(item: SyncQueueItem, error: unknown) {
  if (item.id == null) return false
  const next = nextNutritionSyncItemState(item, error)
  await db.syncQueue.update(item.id, next)
  return next.failed === true
}

export async function enqueueNutritionMutation(
  type:
    | 'insert_meal_entry'
    | 'update_meal_entry'
    | 'delete_meal_entry'
    | 'upsert_food',
  payload: object,
  userId: string | null = null,
) {
  await db.syncQueue.add({
    type,
    userId,
    payload: JSON.stringify(payload),
    createdAt: new Date().toISOString(),
    attempts: 0,
  })
}

export async function syncMealEntryInsert(
  _nhost: NhostClient,
  payload: {
    userId: string
    object: Record<string, unknown>
    food?: Food
    entryId?: string
  },
) {
  const localId = payload.entryId ?? crypto.randomUUID()
  await enqueueNutritionMutation('insert_meal_entry', {
    localId,
    object: payload.object,
  }, payload.userId)
  await cacheMealEntryLocally(payload.userId, localId, payload.object, payload.food)
  return localId
}

export async function syncMealEntryUpdate(
  _nhost: NhostClient,
  id: string,
  changes: Record<string, unknown>,
) {
  await enqueueNutritionMutation('update_meal_entry', { id, changes }, resolveSyncQueueUserId(_nhost))
  await updateCachedMealEntry(id, changes)
}

export async function syncMealEntryDelete(_nhost: NhostClient, id: string) {
  await enqueueNutritionMutation('delete_meal_entry', { id }, resolveSyncQueueUserId(_nhost))
  await removeCachedMealEntry(id)
}

export async function removeMealEntryFromDayCache(id: string) {
  await removeCachedMealEntry(id)
}

export async function syncFoodUpsert(
  _nhost: NhostClient,
  object: Record<string, unknown>,
  userId: string,
  localId?: string,
) {
  const resolvedLocalId = localId ?? stripLocalFoodId(crypto.randomUUID())
  const localFood = buildLocalFood(object, userId, resolvedLocalId)
  await cacheFood(localFood)
  await enqueueNutritionMutation('upsert_food', {
    localId: resolvedLocalId,
    object,
  }, userId)
  return localFood
}

export async function flushNutritionSyncQueue(nhost: NhostClient): Promise<NutritionFlushResult> {
  const userId = resolveSyncQueueUserId(nhost)
  const pending = (await db.syncQueue.orderBy('createdAt').toArray()).filter(
    (item) => isSyncItemOwnedBy(item, userId) && !item.failed,
  )
  const foodIdMap = new Map<string, string>()
  let syncedCount = 0
  let failedCount = 0
  const affectedDates = new Set<string>()

  for (const item of pending) {
    if (item.type !== 'upsert_food') {
      continue
    }

    try {
      const payload = JSON.parse(item.payload) as {
        localId?: string
        object: Record<string, unknown>
      }

      const data = await graphqlRequest<{ insert_foods_one: Food }>(nhost, INSERT_FOOD, {
        object: payload.object,
      })

      if (payload.localId) {
        foodIdMap.set(toLocalFoodId(payload.localId), data.insert_foods_one.id)
        await db.foodsCache.delete(toLocalFoodId(payload.localId))
        await cacheFood(data.insert_foods_one)
      }

      if (item.id != null) {
        await db.syncQueue.delete(item.id)
      }

      syncedCount += 1
    } catch (error) {
      if (await markNutritionSyncError(item, error)) {
        failedCount += 1
      }
    }
  }

  for (const item of pending) {
    if (item.type === 'upsert_food') {
      continue
    }

    if (
      item.type !== 'insert_meal_entry' &&
      item.type !== 'update_meal_entry' &&
      item.type !== 'delete_meal_entry'
    ) {
      continue
    }

    try {
      const payload = JSON.parse(item.payload) as Record<string, unknown>

      if (item.type === 'insert_meal_entry') {
        const object = { ...(payload.object as Record<string, unknown>) }
        const foodId = String(object.food_id ?? '')
        if (isLocalFoodId(foodId) && foodIdMap.has(foodId)) {
          object.food_id = foodIdMap.get(foodId)
        }

        await graphqlRequest(nhost, INSERT_MEAL_LOG_ENTRY, { object })

        const date = String(object.logged_date ?? '')
        if (date) {
          affectedDates.add(date)
        }

        const localId = String(payload.localId ?? '')
        if (localId) {
          await removeCachedMealEntry(localId)
        }
      } else if (item.type === 'update_meal_entry') {
        await graphqlRequest(nhost, UPDATE_MEAL_LOG_ENTRY, {
          id: payload.id,
          changes: payload.changes,
        })
      } else if (item.type === 'delete_meal_entry') {
        await graphqlRequest(nhost, DELETE_MEAL_LOG_ENTRY, { id: payload.id })
      }

      if (item.id != null) {
        await db.syncQueue.delete(item.id)
      }

      syncedCount += 1
    } catch (error) {
      if (await markNutritionSyncError(item, error)) {
        failedCount += 1
      }
    }
  }

  if (failedCount > 0) {
    toast.error(nutritionSyncFailedMessage(failedCount))
  }

  return {
    syncedCount,
    affectedDates: Array.from(affectedDates),
    failedCount,
  }
}

async function cacheMealEntryLocally(
  userId: string,
  localId: string,
  object: Record<string, unknown>,
  food?: Food,
) {
  const date = String(object.logged_date)
  const cacheId = nutritionDayCacheId(userId, date)
  const existing = await db.nutritionDayCache.get(cacheId)
  const entry = {
    id: localId,
    ...object,
    food: food ?? null,
    pending: true,
  }

  await db.nutritionDayCache.put({
    id: cacheId,
    userId,
    date,
    entries: [...(existing?.entries ?? []), entry],
    updatedAt: new Date().toISOString(),
  })
}

async function updateCachedMealEntry(id: string, changes: Record<string, unknown>) {
  const caches = await db.nutritionDayCache.toArray()

  for (const cache of caches) {
    const index = cache.entries.findIndex((entry) => entry.id === id)
    if (index === -1) {
      continue
    }

    const nextEntries = [...cache.entries]
    nextEntries[index] = { ...nextEntries[index], ...changes, pending: true }
    await db.nutritionDayCache.put({
      ...cache,
      entries: nextEntries,
      updatedAt: new Date().toISOString(),
    })
  }
}

async function removeCachedMealEntry(id: string) {
  const caches = await db.nutritionDayCache.toArray()

  for (const cache of caches) {
    const nextEntries = cache.entries.filter((entry) => entry.id !== id)
    if (nextEntries.length === cache.entries.length) {
      continue
    }

    await db.nutritionDayCache.put({
      ...cache,
      entries: nextEntries,
      updatedAt: new Date().toISOString(),
    })
  }
}
