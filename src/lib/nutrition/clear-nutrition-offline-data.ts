import { db, type SyncQueueItem } from '@/lib/db/dexie'
import { NUTRITION_SYNC_QUEUE_TYPES } from '@/lib/graphql/nutrition-sync-queue'

const NUTRITION_SYNC_TYPES = new Set<SyncQueueItem['type']>(NUTRITION_SYNC_QUEUE_TYPES)

export async function clearNutritionOfflineData() {
  await db.nutritionDayCache.clear()

  const pending = await db.syncQueue.toArray()
  await Promise.all(
    pending
      .filter((item) => NUTRITION_SYNC_TYPES.has(item.type))
      .map((item) => (item.id != null ? db.syncQueue.delete(item.id) : Promise.resolve())),
  )
}
