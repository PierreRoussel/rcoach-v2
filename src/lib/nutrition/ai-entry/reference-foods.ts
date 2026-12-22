import type { NhostClient } from '@nhost/nhost-js'

import { GET_AI_REFERENCE_FOODS } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import type { FoodReference } from '@/lib/nutrition/ai-entry/food-reference'
import type { Food } from '@/lib/nutrition/types'

type ReferenceFoodRow = Food & { catalog_slug: string | null }

/** Rattache chaque ligne du catalogue à sa clé de référentiel. */
export function indexReferenceFoods(references: FoodReference[], rows: ReferenceFoodRow[]) {
  const byCode = new Map(rows.flatMap((row) => (row.ciqual_code ? [[row.ciqual_code, row] as const] : [])))
  const bySlug = new Map(rows.flatMap((row) => (row.catalog_slug ? [[row.catalog_slug, row] as const] : [])))
  const foods = new Map<string, Food>()
  for (const reference of references) {
    const row = reference.ciqualCode
      ? byCode.get(reference.ciqualCode)
      : bySlug.get(reference.catalogSlug ?? '')
    if (!row) continue
    const { catalog_slug: _slug, ...food } = row
    foods.set(reference.key, food)
  }
  return foods
}

export async function fetchReferenceFoods(nhost: NhostClient, references: FoodReference[]) {
  const data = await graphqlRequest<{ foods: ReferenceFoodRow[] }>(nhost, GET_AI_REFERENCE_FOODS, {
    ciqualCodes: references.flatMap((reference) => reference.ciqualCode ?? []),
    catalogSlugs: references.flatMap((reference) => reference.catalogSlug ?? []),
  })
  return indexReferenceFoods(references, data.foods)
}
