import type { NhostClient } from '@nhost/nhost-js'

import {
  FOOD_SEARCH_FIELDS,
  SEARCH_CIQUAL_FOODS,
  SEARCH_COMMUNITY_FOODS,
  SEARCH_OFF_CATALOG_FOODS,
  SEARCH_RCOACH_FOODS,
  SEARCH_USER_FOODS,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import {
  buildFoodSearchHaystack,
  extractFoodSearchTokens,
  isFoodCookingStateWord,
  matchesAllFoodSearchTokens,
  normalizeFoodSearchQuery,
  scoreCiqualFoodMatch,
  scoreFoodSearchMatch,
  singularizeFoodSearchWord,
  sortFoodSearchByRelevance,
  sortFoodSearchResults,
} from '@/lib/nutrition/food-search-tokens'
import { resolveFoodSearchSource } from '@/lib/nutrition/food-search-result'
import { expandFoodSearchSynonyms } from '@/lib/nutrition/food-search-synonyms'
import type { Food } from '@/lib/nutrition/types'

export const USER_FOOD_SEARCH_MIN_LENGTH = 2
export const OFF_CATALOG_DB_MIN_LENGTH = 3
export const OFF_CATALOG_CONTAINS_MIN_LENGTH = 5
export const OFF_CATALOG_FALLBACK_MIN_RESULTS = 12
export const CIQUAL_SEARCH_LIMIT = 8
export const COMMUNITY_SEARCH_LIMIT = 8
export const OFF_CATALOG_SEARCH_LIMIT = 10
/** Candidats récupérés par motif (préfixe + contient) avant classement client. */
export const CIQUAL_CANDIDATE_LIMIT = 40
export const OFF_CATALOG_CANDIDATE_LIMIT = 20
/** Catalogue générique RCoach (quelques dizaines d'aliments du sportif). */
export const RCOACH_SEARCH_LIMIT = 6
export const RCOACH_CANDIDATE_LIMIT = 20

type FoodSearchScope = 'user' | 'ciqual' | 'rcoach' | 'community' | 'off'

export type FoodSearchPattern = {
  pattern: string
  mode: 'prefix' | 'contains'
}

export { normalizeFoodSearchQuery }

/**
 * Texte de recherche pour les motifs ILIKE : replié (accents, œ), mots ≥ 4 lettres au
 * singulier, tirets en `_` (joker 1 caractère) et apostrophes en `%` : en base on trouve
 * « d'avoine », « d’avoine » et même l'entité brute « d&apos;avoine » (import CIQUAL).
 * Les mots sont reliés par `%` : le singulier « flocon » doit encore trouver
 * « Flocons d'avoine », « petit pois » « Petits pois » (revue F1).
 */
export function buildFoodSearchDbText(query: string) {
  return stripFoodCookingStateWords(normalizeFoodSearchQuery(query))
    .replace(/[^\s'-]+/g, (word) => singularizeFoodSearchWord(word))
    .replace(/-/g, '_')
    .replace(/'/g, '%')
    .replace(/\s+/g, '%')
}

/**
 * « riz cuit » → « riz » : CIQUAL écrit « Riz blanc, cuit », le motif `%riz cuit%` ne
 * trouverait rien. L'état tapé reste pris en compte par le classement.
 */
function stripFoodCookingStateWords(normalized: string) {
  const words = normalized.split(' ')
  const kept = words.filter((word) => !isFoodCookingStateWord(word))
  return kept.length > 0 && kept.length < words.length ? kept.join(' ') : normalized
}

export function buildFoodSearchPattern(query: string): FoodSearchPattern {
  const normalized = stripFoodCookingStateWords(normalizeFoodSearchQuery(query))
  if (!normalized) {
    return { pattern: '%', mode: 'contains' }
  }

  const dbText = buildFoodSearchDbText(query)

  if (normalized.includes(' ') || normalized.length >= OFF_CATALOG_CONTAINS_MIN_LENGTH) {
    return { pattern: `%${dbText}%`, mode: 'contains' }
  }

  return { pattern: `${dbText}%`, mode: 'prefix' }
}

export function buildFoodSearchContainsPattern(query: string) {
  const dbText = buildFoodSearchDbText(query)
  return dbText ? `%${dbText}%` : '%'
}

export function buildCiqualNamePrefixPattern(query: string) {
  const dbText = buildFoodSearchDbText(query)
  return dbText ? `${dbText}%` : '%'
}

/**
 * Variante « œ » d'un motif : `search_text` (SQL) garde les ligatures telles quelles,
 * « oeuf » doit aussi trouver « Pâtes aux œufs ». Identique au motif sans « oe ».
 */
export function buildFoodSearchAltPattern(pattern: string) {
  return pattern.replace(/oe/g, 'œ')
}

function patternVariables(pattern: string) {
  return { pattern, patternAlt: buildFoodSearchAltPattern(pattern) }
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
  return `{ _or: [{ search_text: { _ilike: ${variable} } }, { search_text: { _ilike: ${variable}Alt } }] }`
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
    case 'rcoach':
      return '{ source: { _eq: rcoach } }'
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
    ...tokens.flatMap((_, index) => [`$token${index}: String!`, `$token${index}Alt: String!`]),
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
      tokens.flatMap((token, index) => {
        const dbToken = buildFoodSearchDbText(token)
        const pattern = scope === 'ciqual' && index === 0 ? `${dbToken}%` : `%${dbToken}%`
        return [
          [`token${index}`, pattern],
          [`token${index}Alt`, buildFoodSearchAltPattern(pattern)],
        ]
      }),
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

/**
 * Catalogue générique RCoach : best effort. Avant déploiement de la migration, Postgres
 * refuse la valeur d'enum `rcoach` → couche vide, le reste de la recherche est intact.
 */
function withoutRcoachFailure(promise: Promise<Food[]>) {
  return promise.catch(() => [] as Food[])
}

function searchRcoachFoodsByTokens(nhost: NhostClient, tokens: string[], query: string) {
  return withoutRcoachFailure(
    searchFoodsByTokens(nhost, tokens, 'rcoach', RCOACH_CANDIDATE_LIMIT).then((foods) =>
      rankCiqualFoodSearchResults(foods, query, tokens).slice(0, RCOACH_SEARCH_LIMIT),
    ),
  )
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

const EMPTY_SYNONYM_LAYERS = {
  ciqualFoods: [] as Food[],
  rcoachFoods: [] as Food[],
  offFoods: [] as Food[],
}

/**
 * Couche synonymes : « blanc de poulet » → « poulet filet » (CIQUAL « Poulet, filet, … »).
 * Recherche par tokens (ordre des mots libre) en CIQUAL et OFF base, en plus de la requête.
 */
async function searchSynonymLayers(
  nhost: NhostClient,
  query: string,
  ciqualLimit: number,
  offLimit: number,
) {
  const synonyms = expandFoodSearchSynonyms(normalizeFoodSearchQuery(query))
  if (synonyms.length === 0) {
    return EMPTY_SYNONYM_LAYERS
  }

  const layers = await Promise.all(
    synonyms.map(async (synonym) => {
      const tokens = extractFoodSearchTokens(synonym)
      const [ciqualFoods, rcoachFoods, offFoods] = await Promise.all([
        searchFoodsByTokens(nhost, tokens, 'ciqual', CIQUAL_CANDIDATE_LIMIT).then((foods) =>
          rankCiqualFoodSearchResults(foods, synonym, tokens).slice(0, ciqualLimit),
        ),
        searchRcoachFoodsByTokens(nhost, tokens, synonym),
        searchFoodsByTokens(nhost, tokens, 'off', offLimit),
      ])
      return { ciqualFoods, rcoachFoods, offFoods }
    }),
  )

  return {
    ciqualFoods: mergeFoodSearchLayers(
      layers.map((layer) => layer.ciqualFoods),
      ciqualLimit,
    ),
    rcoachFoods: mergeFoodSearchLayers(
      layers.map((layer) => layer.rcoachFoods),
      RCOACH_SEARCH_LIMIT,
    ),
    offFoods: mergeFoodSearchLayers(
      layers.map((layer) => layer.offFoods),
      offLimit,
    ),
  }
}

function rankFoodSearchResults(
  foods: Food[],
  query: string,
  tokens: string[],
  userId: string | undefined,
) {
  return sortFoodSearchResults(foods, query, tokens, (food) => ({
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
    ...patternVariables(pattern),
    limit,
  })

  return response.foods
}

type CatalogCandidatesResponse = {
  prefixMatches: Food[]
  containsMatches: Food[]
}

async function fetchCatalogCandidates(
  nhost: NhostClient,
  document: string,
  query: string,
  containsPattern: string,
  candidateLimit: number,
) {
  const prefix = buildCiqualNamePrefixPattern(query)
  const response = await graphqlRequest<CatalogCandidatesResponse>(nhost, document, {
    prefix,
    prefixAlt: buildFoodSearchAltPattern(prefix),
    ...patternVariables(containsPattern),
    limit: candidateLimit,
  })

  return mergeFoodSearchLayers(
    [response.prefixMatches ?? [], response.containsMatches ?? []],
    candidateLimit * 2,
  )
}

/** OFF base : nom qui commence par la recherche devant, puis pertinence des tokens. */
function rankOffCatalogFoods(foods: Food[], query: string, tokens: string[]) {
  const normalizedQuery = normalizeFoodSearchQuery(query)
  return sortFoodSearchByRelevance(
    foods,
    query,
    tokens,
    (food) => buildFoodSearchHaystack(food.name, food.brand, food.barcode),
    (food, haystack) =>
      scoreFoodSearchMatch(haystack, query, tokens) +
      (normalizedQuery && buildFoodSearchHaystack(food.name).startsWith(normalizedQuery)
        ? 20
        : 0),
  )
}

async function searchCiqualFoods(
  nhost: NhostClient,
  query: string,
  containsPattern: string,
  limit: number,
) {
  const candidates = await fetchCatalogCandidates(
    nhost,
    SEARCH_CIQUAL_FOODS,
    query,
    containsPattern,
    Math.max(limit, CIQUAL_CANDIDATE_LIMIT),
  )

  const tokens = extractFoodSearchTokens(query)
  return rankCiqualFoodSearchResults(candidates, query, tokens).slice(0, limit)
}

async function searchRcoachFoods(nhost: NhostClient, query: string, containsPattern: string) {
  return withoutRcoachFailure(
    fetchCatalogCandidates(
      nhost,
      SEARCH_RCOACH_FOODS,
      query,
      containsPattern,
      RCOACH_CANDIDATE_LIMIT,
    ).then((candidates) =>
      rankCiqualFoodSearchResults(candidates, query, extractFoodSearchTokens(query)).slice(
        0,
        RCOACH_SEARCH_LIMIT,
      ),
    ),
  )
}

async function searchOffCatalogFoods(
  nhost: NhostClient,
  query: string,
  containsPattern: string,
  limit: number,
) {
  const candidates = await fetchCatalogCandidates(
    nhost,
    SEARCH_OFF_CATALOG_FOODS,
    query,
    containsPattern,
    Math.max(limit, OFF_CATALOG_CANDIDATE_LIMIT),
  )

  const tokens = extractFoodSearchTokens(query)
  return rankOffCatalogFoods(candidates, query, tokens).slice(0, limit)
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
  // Best effort, lancé tôt (« pb » → « beurre de cacahuete » dès 2 caractères).
  const synonymPromise = searchSynonymLayers(nhost, trimmed, ciqualLimit, offCatalogLimit).catch(
    () => EMPTY_SYNONYM_LAYERS,
  )

  const searchCatalog = trimmed.length >= OFF_CATALOG_DB_MIN_LENGTH
  const containsPattern = buildFoodSearchContainsPattern(trimmed)
  // Requête courte : début de mot seulement (« riz » → « Galette de riz », pas « Chorizo »).
  const ciqualContainsPattern =
    mode === 'prefix' ? `% ${buildFoodSearchDbText(trimmed)}%` : containsPattern

  // Une seule vague réseau : mes aliments, communauté, CIQUAL, générique RCoach, OFF base
  // et synonymes.
  // CIQUAL (~3 000 lignes) est toujours cherché en préfixe + contient ; OFF base (gros
  // volume) suit le mode du motif, avec repli « contient » seulement si nécessaire.
  const [userFoods, communityFoods, ciqualFoods, rcoachFoods, initialOffFoods, synonymFoods] =
    await Promise.all([
      userId
        ? graphqlRequest<{ foods: Food[] }>(nhost, SEARCH_USER_FOODS, {
            userId,
            ...patternVariables(pattern),
            limit: userLimit,
          }).then((response) => response.foods)
        : Promise.resolve([]),
      searchCommunityFoods(nhost, userId, pattern, communityLimit),
      searchCatalog
        ? searchCiqualFoods(nhost, trimmed, ciqualContainsPattern, ciqualLimit)
        : Promise.resolve([]),
      searchCatalog
        ? searchRcoachFoods(nhost, trimmed, ciqualContainsPattern)
        : Promise.resolve([]),
      searchCatalog
        ? searchOffCatalogFoods(nhost, trimmed, pattern, offCatalogLimit)
        : Promise.resolve([]),
      synonymPromise,
    ])

  let offFoods = initialOffFoods

  if (
    searchCatalog &&
    mode === 'prefix' &&
    ciqualFoods.length + offFoods.length < OFF_CATALOG_FALLBACK_MIN_RESULTS
  ) {
    const fallback = await searchOffCatalogFoods(
      nhost,
      trimmed,
      containsPattern,
      offCatalogLimit,
    )
    offFoods = mergeFoodSearchLayers([offFoods, fallback], offCatalogLimit)
  }

  // Couches : mes aliments → CIQUAL → générique RCoach (+ synonymes) → communauté →
  // OFF base (+ synonymes). OFF live : useFoodSearch.
  let results = mergeFoodSearchLayers(
    [
      userFoods,
      ciqualFoods,
      rcoachFoods,
      synonymFoods.ciqualFoods,
      synonymFoods.rcoachFoods,
      communityFoods,
      offFoods,
      synonymFoods.offFoods,
    ],
    totalLimit,
  )

  if (tokens.length >= 2 && !hasRelevantFoodMatches(results, trimmed)) {
    const tokenLayers = await Promise.all([
      searchFoodsByTokens(nhost, tokens, 'user', userLimit, userId),
      trimmed.length >= OFF_CATALOG_DB_MIN_LENGTH
        ? searchFoodsByTokens(nhost, tokens, 'ciqual', CIQUAL_CANDIDATE_LIMIT).then((foods) =>
            rankCiqualFoodSearchResults(foods, trimmed, tokens).slice(0, ciqualLimit),
          )
        : Promise.resolve([]),
      trimmed.length >= OFF_CATALOG_DB_MIN_LENGTH
        ? searchRcoachFoodsByTokens(nhost, tokens, trimmed)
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
