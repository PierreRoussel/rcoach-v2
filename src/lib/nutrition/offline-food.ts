import { db } from '@/lib/db/dexie'
import {
  buildFoodSearchHaystack,
  extractFoodSearchTokens,
  matchesAllFoodSearchTokens,
  normalizeFoodSearchQuery,
  sortFoodSearchResultsGrouped,
} from '@/lib/nutrition/food-search-tokens'
import type { Food } from '@/lib/nutrition/types'

export function createLocalFoodId(): string {
  return crypto.randomUUID()
}

export function isLocalFoodId(id: string) {
  return id.startsWith('local:')
}

export function toLocalFoodId(id: string) {
  return id.startsWith('local:') ? id : `local:${id}`
}

export function stripLocalFoodId(id: string) {
  return id.startsWith('local:') ? id.slice('local:'.length) : id
}

export async function cacheFood(food: Food) {
  await db.foodsCache.put(food)
}

/** Mise en cache groupée (une transaction IndexedDB au lieu d'une par aliment). */
export async function cacheFoods(foods: Food[]) {
  if (foods.length === 0) {
    return
  }
  await db.foodsCache.bulkPut(foods)
}

export async function getCachedFood(id: string) {
  return db.foodsCache.get(id)
}

export async function searchCachedFoods(query: string, limit = 20) {
  const normalized = normalizeFoodSearchQuery(query)
  if (!normalized) {
    return []
  }

  const tokens = extractFoodSearchTokens(query)
  const foods = await db.foodsCache.toArray()

  const matches = foods.filter((food) => {
    const haystack = buildFoodSearchHaystack(food.name, food.brand, food.barcode)
    if (tokens.length >= 2) {
      return matchesAllFoodSearchTokens(haystack, tokens)
    }

    return haystack.includes(normalized)
  })

  // Même ordre qu'en ligne (CIQUAL pertinent d'abord) avant de couper.
  return sortFoodSearchResultsGrouped(matches, query, tokens, (food) => ({
    source: food.source,
    name: food.name,
    brand: food.brand,
    barcode: food.barcode,
  })).slice(0, limit)
}

export function buildLocalFood(
  object: Record<string, unknown>,
  userId: string,
  localId = createLocalFoodId(),
): Food {
  const now = new Date().toISOString()

  return {
    id: toLocalFoodId(localId),
    user_id:
      object.source === 'open_food_facts' || object.source === 'ciqual' ? null : userId,
    barcode: (object.barcode as string | null) ?? null,
    name: String(object.name ?? ''),
    brand: (object.brand as string | null) ?? null,
    calories: Number(object.calories ?? 0),
    carbs_g: Number(object.carbs_g ?? 0),
    protein_g: Number(object.protein_g ?? 0),
    fat_g: Number(object.fat_g ?? 0),
    salt_g: (object.salt_g as number | null) ?? null,
    sugar_g: (object.sugar_g as number | null) ?? null,
    saturated_fat_g: (object.saturated_fat_g as number | null) ?? null,
    serving_size_g: Number(object.serving_size_g ?? 100),
    serving_label: String(object.serving_label ?? '100 g'),
    source:
      object.source === 'open_food_facts'
        ? 'open_food_facts'
        : object.source === 'ciqual'
          ? 'ciqual'
          : 'user',
    off_product_id: (object.off_product_id as string | null) ?? null,
    ciqual_code: (object.ciqual_code as string | null) ?? null,
    created_at: now,
    updated_at: now,
  }
}
