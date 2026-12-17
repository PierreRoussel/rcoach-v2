import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cacheFood, cacheFoods, searchCachedFoods } from '@/lib/nutrition/offline-food'
import { findFoodByBarcodeInDatabase } from '@/lib/nutrition/barcode-lookup'
import { resolveOffDraftFromBarcode } from '@/lib/nutrition/off-product-lookup'
import {
  OFF_CATALOG_DB_MIN_LENGTH,
  searchFoodsInDatabase,
  shouldSearchOffLive,
  USER_FOOD_SEARCH_MIN_LENGTH,
} from '@/lib/nutrition/food-search'
import {
  extractFoodSearchTokens,
  sortFoodSearchResultsGrouped,
} from '@/lib/nutrition/food-search-tokens'
import {
  mapFoodToSearchResult,
  type FoodSearchResult,
} from '@/lib/nutrition/food-search-result'
import {
  OFF_MIN_QUERY_LENGTH,
  searchOffProducts,
  type OffFoodDraft,
} from '@/lib/nutrition/open-food-facts'
import { useAuth } from '@/lib/nhost/AuthProvider'

export type { FoodSearchResult }
export { mapFoodToSearchResult }

export type FoodSearchOptions = {
  searchOffExternally?: boolean
}

export function mapOffDraftToFoodSearchResult(draft: OffFoodDraft): FoodSearchResult {
  return {
    id: `off:${draft.offProductId}`,
    name: draft.name,
    brand: draft.brand,
    calories: draft.calories,
    carbsG: draft.carbsG,
    proteinG: draft.proteinG,
    fatG: draft.fatG,
    servingSizeG: draft.servingSizeG,
    servingLabel: draft.servingLabel,
    source: 'open_food_facts_live',
    barcode: draft.barcode,
    offProductId: draft.offProductId,
    offDraft: draft,
  }
}

/** Assez court pour paraître instantané, assez long pour ne pas requêter à chaque lettre. */
const SEARCH_DEBOUNCE_MS = 300
const DB_SEARCH_STALE_MS = 60_000

function isBarcodeQuery(query: string) {
  return /^\d{8,14}$/.test(query.trim())
}

export function useFoodSearch(
  query: string,
  enabled = true,
  options: FoodSearchOptions = {},
) {
  const { nhost, isAuthenticated, user } = useAuth()
  const isOnline = useOnlineStatus()
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS)
  const trimmed = debouncedQuery.trim()
  const searchOffExternally = options.searchOffExternally ?? false
  const isDebouncing =
    enabled && query.trim() !== trimmed && query.trim().length >= USER_FOOD_SEARCH_MIN_LENGTH
  const isBarcode = isBarcodeQuery(trimmed)
  const dbSearchEnabled =
    isAuthenticated && enabled && trimmed.length >= USER_FOOD_SEARCH_MIN_LENGTH && !isBarcode

  const dbQuery = useQuery({
    queryKey: ['food-search-db', trimmed, user?.id],
    enabled: dbSearchEnabled,
    queryFn: async () => {
      try {
        const foods = await searchFoodsInDatabase(nhost, trimmed, {
          userId: user?.id,
        })

        // Cache best effort : un échec IndexedDB ne doit pas masquer les résultats.
        await cacheFoods(foods).catch(() => undefined)

        return foods
      } catch {
        return searchCachedFoods(trimmed, 25)
      }
    },
    staleTime: DB_SEARCH_STALE_MS,
    retry: false,
  })

  const offSearchEnabled =
    !isBarcode &&
    isOnline &&
    trimmed.length >= USER_FOOD_SEARCH_MIN_LENGTH &&
    (searchOffExternally ||
      (dbQuery.isSuccess &&
        trimmed.length >= OFF_MIN_QUERY_LENGTH &&
        shouldSearchOffLive(dbQuery.data ?? [], trimmed)))

  const barcodeQuery = useQuery({
    queryKey: ['food-search-barcode', trimmed, isOnline],
    // Hors ligne : findFoodByBarcodeInDatabase retombe sur le cache Dexie.
    enabled: enabled && isBarcode,
    queryFn: async () => {
      const food = await findFoodByBarcodeInDatabase(isOnline ? nhost : null, trimmed)
      if (food) {
        await cacheFood(food).catch(() => undefined)
        return [mapFoodToSearchResult(food, undefined, user?.id)]
      }

      if (!isOnline) {
        return []
      }

      const draft = await resolveOffDraftFromBarcode(nhost, trimmed)
      return draft ? [mapOffDraftToFoodSearchResult(draft)] : []
    },
    staleTime: DB_SEARCH_STALE_MS,
    retry: false,
  })

  const offQuery = useQuery({
    queryKey: ['food-search-off', trimmed, searchOffExternally],
    enabled: enabled && offSearchEnabled,
    queryFn: async () => searchOffProducts(trimmed, 15),
    staleTime: DB_SEARCH_STALE_MS,
    retry: false,
  })

  const results = useMemo(() => {
    const tokens = extractFoodSearchTokens(trimmed)

    if (isBarcode) {
      return sortFoodSearchResultsGrouped(
        barcodeQuery.data ?? [],
        trimmed,
        tokens,
        (result) => ({
          source: result.source,
          name: result.name,
          brand: result.brand,
          barcode: result.barcode,
        }),
      )
    }

    const merged = new Map<string, FoodSearchResult>()

    for (const food of dbQuery.data ?? []) {
      const key = food.ciqual_code
        ? `ciqual:${food.ciqual_code}`
        : (food.off_product_id ?? food.id)
      merged.set(key, mapFoodToSearchResult(food, undefined, user?.id))
    }

    for (const draft of offQuery.data ?? []) {
      if (merged.has(draft.offProductId)) {
        continue
      }

      merged.set(draft.offProductId, mapOffDraftToFoodSearchResult(draft))
    }

    return sortFoodSearchResultsGrouped(
      Array.from(merged.values()),
      trimmed,
      tokens,
      (result) => ({
        source: result.source,
        name: result.name,
        brand: result.brand,
        barcode: result.barcode,
      }),
    )
  }, [barcodeQuery.data, dbQuery.data, isBarcode, offQuery.data, trimmed, user?.id])

  return {
    results,
    isLoading:
      isDebouncing ||
      dbQuery.isLoading ||
      offQuery.isLoading ||
      barcodeQuery.isLoading,
    isFetching:
      isDebouncing ||
      dbQuery.isFetching ||
      offQuery.isFetching ||
      barcodeQuery.isFetching,
    offSearchEnabled,
    canTriggerOffSearch:
      enabled &&
      !isBarcode &&
      isOnline &&
      trimmed.length >= USER_FOOD_SEARCH_MIN_LENGTH &&
      trimmed.length < OFF_MIN_QUERY_LENGTH,
    catalogSearchEnabled: trimmed.length >= OFF_CATALOG_DB_MIN_LENGTH,
    hasSearchedLocalCatalog: dbQuery.isSuccess,
    error: dbQuery.error,
  }
}

export { OFF_MIN_QUERY_LENGTH, OFF_CATALOG_DB_MIN_LENGTH, USER_FOOD_SEARCH_MIN_LENGTH }
