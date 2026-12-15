import type { NhostClient } from '@nhost/nhost-js'

import {
  FOOD_SEARCH_FIELDS,
  SEARCH_CIQUAL_FOODS,
  SEARCH_COMMUNITY_FOODS,
  SEARCH_OFF_CATALOG_FOODS,
  SEARCH_USER_FOODS,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import {
  buildFoodSearchHaystack,
  extractFoodSearchTokens,
  matchesAllFoodSearchTokens,
  normalizeFoodSearchQuery,
  scoreCiqualFoodMatch,
  sortFoodSearchByRelevance,
  sortFoodSearchResultsGrouped,
} from '@/lib/nutrition/food-search-tokens'
import { resolveFoodSearchSource } from '@/lib/nutrition/food-search-result'
import type { Food } from '@/lib/nutrition/types'

export const USER_FOOD_SEARCH_MIN_LENGTH = 2
export const OFF_CATALOG_DB_MIN_LENGTH = 3
export const OFF_CATALOG_CONTAINS_MIN_LENGTH = 5
export const OFF_CATALOG_FALLBACK_MIN_RESULTS = 12
export const CIQUAL_SEARCH_LIMIT = 8
export const COMMUNITY_SEARCH_LIMIT = 8
export const OFF_CATALOG_SEARCH_LIMIT = 10

type FoodSearchScope = 'user' | 'ciqual' | 'community' | 'off'

export type FoodSearchPattern = {
  pattern: string
  mode: 'prefix' | 'contains'
}

export { normalizeFoodSearchQuery }

export function buildFoodSearchPattern(query: string): FoodSearchPattern {
  const normalized = normalizeFoodSearchQuery(query)
  if (!normalized) {
    return { pattern: '%', mode: 'contains' }
  }

  if (normalized.includes(' ') || normalized.length >= OFF_CATALOG_CONTAINS_MIN_LENGTH) {
    return { pattern: `%${normalized}%`, mode: 'contains' }
  }

  return { pattern: `${normalized}%`, mode: 'prefix' }
}

export function buildFoodSearchContainsPattern(query: string) {
  const normalized = normalizeFoodSearchQuery(query)
  return normalized ? `%${normalized}%` : '%'
}

export function buildCiqualNamePrefixPattern(query: string) {
  const normalized = normalizeFoodSearchQuery(query)
  return normalized ? `${normalized}%` : '%'
}

function catalogFoodKey(food: Food) {
  if (food.ciqual_code) {
    return `ciqual:${food.ciqual_code}`
  }
  if (food.off_product_id) {
    return `off:${food.off_product_id}`
  }
  return food.id
}

function mergeFoodSearchLayers(layers: Food[][], limit: number) {
  const merged = new Map<string, Food>()

  for (const layer of layers) {
    for (const food of layer) {
      const key = food.user_id ? food.id : catalogFoodKey(food)
      if (!merged.has(key)) {
        merged.set(key, food)
      }
    }

    if (merged.size >= limit) {
      break
    }
  }

  return Array.from(merged.values()).slice(0, limit)
}

function buildTokenMatchCondition(variable: string) {
  return `{ search_text: { _ilike: ${variable} } }`
}

function scopeNeedsUserId(scope: FoodSearchScope) {
  return scope === 'user' || scope === 'community'
}

function buildTokenScopeCondition(scope: FoodSearchScope) {
  switch (scope) {
    case 'user':
      return '{ user_id: { _eq: $userId } }'
    case 'ciqual':
      return '{ source: { _eq: ciqual } }'
    case 'community':
      return '{ source: { _eq: user } }\n            { _or: [{ user_id: { _neq: $userId } }, { user_id: { _is_null: true } }] }'
    case 'off':
      return '{ source: { _eq: open_food_facts } }'
  }
}

export function buildTokenAndSearchQuery(tokens: string[], scope: FoodSearchScope) {
  const scopeVariable = scopeNeedsUserId(scope) ? '$userId: uuid!, ' : ''
  const variableDefinitions = [
    scopeVariable,
    ...tokens.map((_, index) => `$token${index}: String!`),
    '$limit: Int!',
  ].join(', ')
  const tokenConditions = tokens
    .map((_, index) => buildTokenMatchCondition(`$token${index}`))
    .join('\n            ')
  const scopeCondition = buildTokenScopeCondition(scope)

  return `
    query SearchFoodsByTokens(${variableDefinitions}) {
      foods(
        where: {
          _and: [
            ${scopeCondition}
            ${tokenConditions}
          ]
        }
        order_by: [{ name: asc }]
        limit: $limit
      ) {
${FOOD_SEARCH_FIELDS}
      }
    }
  `
}

async function searchFoodsByTokens(
  nhost: NhostClient,
  tokens: string[],
  scope: FoodSearchScope,
  limit: number,
  userId?: string,
) {
  if (tokens.length === 0) {
    return []
  }

  if (scopeNeedsUserId(scope) && !userId) {
    return []
  }

  const variables = {
    ...(scopeNeedsUserId(scope) ? { userId } : {}),
    ...Object.fromEntries(
      tokens.map((token, index) => [
        `token${index}`,
        scope === 'ciqual' && index === 0 ? `${token}%` : `%${token}%`,
      ]),
    ),
    limit,
  }

  const response = await graphqlRequest<{ foods: Food[] }>(
    nhost,
    buildTokenAndSearchQuery(tokens, scope),
    variables,
  )

  return response.foods
}

function rankCiqualFoodSearchResults(foods: Food[], query: string, tokens: string[]) {
  return sortFoodSearchByRelevance(
    foods,
    query,
    tokens,
    (food) => buildFoodSearchHaystack(food.name, food.brand, food.barcode),
    (food) => scoreCiqualFoodMatch(food.name, query, tokens),
  )
}

function rankFoodSearchResults(
  foods: Food[],
  query: string,
  tokens: string[],
  userId: string | undefined,
) {
  return sortFoodSearchResultsGrouped(foods, query, tokens, (food) => ({
    source: resolveFoodSearchSource(food, userId),
    name: food.name,
    brand: food.brand,
    barcode: food.barcode,
  }))
}

type FoodSearchMatchInput = {
  name: string
  brand?: string | null
  barcode?: string | null
}

/** Résultats qui contiennent tous les tokens de la requête (tous si < 2 tokens). */
export function countRelevantFoodMatches(foods: FoodSearchMatchInput[], query: string) {
  const tokens = extractFoodSearchTokens(query)
  if (tokens.length < 2) {
    return foods.length
  }

  return foods.filter((food) =>
    matchesAllFoodSearchTokens(
      buildFoodSearchHaystack(food.name, food.brand, food.barcode),
      tokens,
    ),
  ).length
}

function hasRelevantFoodMatches(foods: Food[], query: string) {
  return countRelevantFoodMatches(foods, query) > 0
}

/** OFF live : uniquement si la base renvoie trop peu de résultats pertinents. */
export function shouldSearchOffLive(
  foods: FoodSearchMatchInput[],
  query: string,
  minResults = OFF_CATALOG_FALLBACK_MIN_RESULTS,
) {
  return countRelevantFoodMatches(foods, query) < minResults
}

async function searchCommunityFoods(
  nhost: NhostClient,
  userId: string | undefined,
  pattern: string,
  limit: number,
) {
  if (!userId) {
    return []
  }

  const response = await graphqlRequest<{ foods: Food[] }>(nhost, SEARCH_COMMUNITY_FOODS, {
    userId,
    pattern,
    limit,
  })

  return response.foods
}

async function searchCiqualFoods(
  nhost: NhostClient,
  query: string,
  containsPattern: string,
  limit: number,
) {
  const response = await graphqlRequest<{ foods: Food[] }>(nhost, SEARCH_CIQUAL_FOODS, {
    namePrefix: buildCiqualNamePrefixPattern(query),
    containsPattern,
    limit,
  })

  const tokens = extractFoodSearchTokens(query)
  return rankCiqualFoodSearchResults(response.foods, query, tokens).slice(0, limit)
}

async function searchCatalogFoods(
  nhost: NhostClient,
  query: string,
  containsPattern: string,
  ciqualLimit: number,
  offLimit: number,
) {
  const [ciqualFoods, offResponse] = await Promise.all([
    searchCiqualFoods(nhost, query, containsPattern, ciqualLimit),
    graphqlRequest<{ foods: Food[] }>(nhost, SEARCH_OFF_CATALOG_FOODS, {
      pattern: containsPattern,
      limit: offLimit,
    }),
  ])

  return {
    ciqualFoods,
    offFoods: offResponse.foods,
  }
}

export async function searchFoodsInDatabase(
  nhost: NhostClient,
  query: string,
  options: {
    userId?: string
    userLimit?: number
    ciqualLimit?: number
    communityLimit?: number
    offLimit?: number
    catalogLimit?: number
    totalLimit?: number
  } = {},
) {
  const trimmed = query.trim()
  const userId = options.userId
  const userLimit = options.userLimit ?? 10
  const ciqualLimit = options.ciqualLimit ?? CIQUAL_SEARCH_LIMIT
  const communityLimit = options.communityLimit ?? COMMUNITY_SEARCH_LIMIT
  const offCatalogLimit =
    options.offLimit ?? options.catalogLimit ?? OFF_CATALOG_SEARCH_LIMIT
  const totalLimit = options.totalLimit ?? 25
  const tokens = extractFoodSearchTokens(trimmed)

  if (trimmed.length < USER_FOOD_SEARCH_MIN_LENGTH) {
    return []
  }

  const { pattern, mode } = buildFoodSearchPattern(trimmed)

  const [userFoods, communityFoods] = await Promise.all([
    userId
      ? graphqlRequest<{ foods: Food[] }>(nhost, SEARCH_USER_FOODS, {
          userId,
          pattern,
          limit: userLimit,
        }).then((response) => response.foods)
      : Promise.resolve([]),
    searchCommunityFoods(nhost, userId, pattern, communityLimit),
  ])

  let ciqualFoods: Food[] = []
  let offFoods: Food[] = []

  if (trimmed.length >= OFF_CATALOG_DB_MIN_LENGTH) {
    const catalog = await searchCatalogFoods(
      nhost,
      trimmed,
      pattern,
      ciqualLimit,
      offCatalogLimit,
    )
    ciqualFoods = catalog.ciqualFoods
    offFoods = catalog.offFoods

    if (
      mode === 'prefix' &&
      ciqualFoods.length + offFoods.length < OFF_CATALOG_FALLBACK_MIN_RESULTS
    ) {
      const fallback = await searchCatalogFoods(
        nhost,
        trimmed,
        buildFoodSearchContainsPattern(trimmed),
        ciqualLimit,
        offCatalogLimit,
      )
      ciqualFoods = mergeFoodSearchLayers([ciqualFoods, fallback.ciqualFoods], ciqualLimit)
      offFoods = mergeFoodSearchLayers([offFoods, fallback.offFoods], offCatalogLimit)
    }
  }

  // Couches : mes aliments → CIQUAL → communauté → OFF base (OFF live : useFoodSearch).
  let results = mergeFoodSearchLayers(
    [userFoods, ciqualFoods, communityFoods, offFoods],
    totalLimit,
  )

  if (tokens.length >= 2 && !hasRelevantFoodMatches(results, trimmed)) {
    const tokenLayers = await Promise.all([
      searchFoodsByTokens(nhost, tokens, 'user', userLimit, userId),
      trimmed.length >= OFF_CATALOG_DB_MIN_LENGTH
        ? searchFoodsByTokens(nhost, tokens, 'ciqual', ciqualLimit).then((foods) =>
            rankCiqualFoodSearchResults(foods, trimmed, tokens).slice(0, ciqualLimit),
          )
        : Promise.resolve([]),
      searchFoodsByTokens(nhost, tokens, 'community', communityLimit, userId),
      trimmed.length >= OFF_CATALOG_DB_MIN_LENGTH
        ? searchFoodsByTokens(nhost, tokens, 'off', offCatalogLimit)
        : Promise.resolve([]),
    ])

    results = mergeFoodSearchLayers(
      [results, ...tokenLayers],
      totalLimit,
    )
  }

  return rankFoodSearchResults(results, trimmed, tokens, userId).slice(0, totalLimit)
}
