import type { NhostClient } from '@nhost/nhost-js'

import { db } from '@/lib/db/dexie'
import { GET_FOODS_BY_BARCODE_VARIANTS } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import type { Food } from '@/lib/nutrition/types'

export function normalizeBarcodeInput(barcode: string) {
  return barcode.trim().replace(/\D/g, '')
}

export function buildBarcodeLookupVariants(barcode: string) {
  const trimmed = barcode.trim()
  const normalized = normalizeBarcodeInput(barcode)
  if (!normalized) {
    return []
  }

  const variants = new Set<string>([normalized])
  if (trimmed !== normalized) {
    variants.add(trimmed)
  }

  if (normalized.length === 12) {
    variants.add(`0${normalized}`)
  }

  if (normalized.length === 13 && normalized.startsWith('0')) {
    variants.add(normalized.slice(1))
  }

  if (normalized.length === 13 && !normalized.startsWith('0')) {
    variants.add(`0${normalized}`)
  }

  if (normalized.length === 14 && normalized.startsWith('0')) {
    variants.add(normalized.slice(1))
  }

  return [...variants]
}

/**
 * Meilleure correspondance en respectant l'ordre des variantes, puis `barcode` avant
 * `off_product_id` (même priorité que l'ancienne boucle variante par variante).
 */
export function pickBarcodeMatch(foods: Food[], variants: string[]): Food | null {
  for (const variant of variants) {
    const match = foods.find((food) => food.barcode === variant)
    if (match) {
      return match
    }
  }

  for (const variant of variants) {
    const match = foods.find((food) => food.off_product_id === variant)
    if (match) {
      return match
    }
  }

  return null
}

async function findFoodByBarcodeVariantsInCache(variants: string[]) {
  const [byBarcode, byOffId] = await Promise.all([
    db.foodsCache.where('barcode').anyOf(variants).toArray(),
    db.foodsCache.where('off_product_id').anyOf(variants).toArray(),
  ])

  return pickBarcodeMatch([...byBarcode, ...byOffId], variants)
}

export async function findFoodByBarcodeInDatabase(
  nhost: NhostClient | null | undefined,
  barcode: string,
): Promise<Food | null> {
  const variants = buildBarcodeLookupVariants(barcode)
  if (variants.length === 0) {
    return null
  }

  if (nhost) {
    try {
      const data = await graphqlRequest<{ by_barcode: Food[]; by_off_product_id: Food[] }>(
        nhost,
        GET_FOODS_BY_BARCODE_VARIANTS,
        { variants },
      )
      const match = pickBarcodeMatch([...data.by_barcode, ...data.by_off_product_id], variants)
      if (match) {
        return match
      }
    } catch {
      // Hors ligne / erreur réseau : cache Dexie ci-dessous.
    }
  }

  return findFoodByBarcodeVariantsInCache(variants)
}
