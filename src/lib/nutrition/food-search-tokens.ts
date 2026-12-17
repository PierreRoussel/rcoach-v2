import { expandFoodSearchSynonyms } from '@/lib/nutrition/food-search-synonyms'

const FOOD_SEARCH_STOP_WORDS = new Set([
  'a',
  'au',
  'aux',
  'd',
  'de',
  'des',
  'du',
  'en',
  'et',
  'l',
  'la',
  'le',
  'les',
  'un',
  'une',
])

export const FOOD_SEARCH_MIN_TOKEN_LENGTH = 2
export const FOOD_SEARCH_MAX_TOKENS = 6

const ACCENT_FROM = 'àâäáãåçèéêëíìîïñòóôöõùúûüýÿÀÂÄÁÃÅÇÈÉÊËÍÌÎÏÑÒÓÔÖÕÙÚÛÜÝ'
const ACCENT_TO = 'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY'

/** Ligatures et ponctuation typographique (claviers mobiles) → forme ASCII. */
const FOOD_SEARCH_LIGATURES: Array<[RegExp, string]> = [
  // Entités XML brutes stockées par l'import CIQUAL (« d&apos;oie »).
  [/&(apos|#39);/g, "'"],
  [/&amp;/g, '&'],
  [/œ/g, 'oe'],
  [/Œ/g, 'OE'],
  [/æ/g, 'ae'],
  [/Æ/g, 'AE'],
  [/[\u2018\u2019\u201B\u02BC\u00B4`]/g, "'"],
  [/[\u2010\u2011\u2012\u2013\u2014]/g, '-'],
]

export function foldFoodSearchText(value: string) {
  let unified = value
  for (const [pattern, replacement] of FOOD_SEARCH_LIGATURES) {
    unified = unified.replace(pattern, replacement)
  }

  return unified
    .split('')
    .map((char) => {
      const index = ACCENT_FROM.indexOf(char)
      return index >= 0 ? ACCENT_TO[index]! : char
    })
    .join('')
}

export function normalizeFoodSearchQuery(query: string) {
  return foldFoodSearchText(query.trim().toLowerCase()).replace(/\s+/g, ' ')
}

/** Espaces, apostrophes (« d'avoine ») et tirets séparent les mots. */
const FOOD_SEARCH_TOKEN_SEPARATOR = /[\s'-]+/

export const FOOD_SEARCH_SINGULAR_MIN_LENGTH = 4

/**
 * Racine singulier pour les motifs SQL : retire le « s » / « x » final des mots
 * d'au moins 4 lettres (« flocons » → « flocon », « oeufs » → « oeuf »).
 * La racine reste un préfixe de la forme plurielle : le motif ne fait qu'élargir.
 */
export function singularizeFoodSearchWord(word: string) {
  if (word.length < FOOD_SEARCH_SINGULAR_MIN_LENGTH || /ss$/.test(word)) {
    return word
  }

  return /[sx]$/.test(word) ? word.slice(0, -1) : word
}

export function extractFoodSearchTokens(query: string) {
  const normalized = normalizeFoodSearchQuery(query)
  if (!normalized) {
    return []
  }

  const tokens = normalized
    .split(FOOD_SEARCH_TOKEN_SEPARATOR)
    .map((token) => token.trim())
    .filter(
      (token) =>
        token.length >= FOOD_SEARCH_MIN_TOKEN_LENGTH &&
        !FOOD_SEARCH_STOP_WORDS.has(token),
    )

  return [...new Set(tokens)].slice(0, FOOD_SEARCH_MAX_TOKENS)
}

export function buildFoodSearchHaystack(
  name: string,
  brand?: string | null,
  barcode?: string | null,
) {
  return foldFoodSearchText(
    [name, brand, barcode].filter(Boolean).join(' ').toLowerCase(),
  )
}

export function foodSearchTokenMatches(haystack: string, token: string) {
  if (!token) {
    return true
  }

  if (haystack.includes(token)) {
    return true
  }

  return haystack.split(/[\s,.;/+-]+/).some((word) => {
    if (!word) {
      return false
    }

    return word.startsWith(token) || token.startsWith(word)
  })
}

export function matchesAllFoodSearchTokens(haystack: string, tokens: string[]) {
  if (tokens.length === 0) {
    return true
  }

  return tokens.every((token) => foodSearchTokenMatches(haystack, token))
}

export function scoreFoodSearchMatch(
  haystack: string,
  query: string,
  tokens: string[],
  options: { sourceBoost?: number } = {},
) {
  const normalizedQuery = normalizeFoodSearchQuery(query)
  let score = options.sourceBoost ?? 0

  if (normalizedQuery && haystack.includes(normalizedQuery)) {
    score += 100
  }

  for (const token of tokens) {
    if (haystack.includes(token)) {
      score += 10
    } else if (foodSearchTokenMatches(haystack, token)) {
      score += 6
    }
  }

  return score
}

/** Aliments consignés cuits : « riz » doit remonter « Riz blanc, cuit » avant le cru. */
const COOKED_STAPLE_TOKENS = new Set([
  'riz',
  'pates',
  'pate',
  'spaghetti',
  'quinoa',
  'semoule',
  'boulgour',
  'lentilles',
  'lentille',
  'haricots',
  'pois',
  'flageolets',
  'ble',
])

export type FoodCookingState = 'cru' | 'cuit'

const RAW_STATE_PATTERN = /\bcrue?s?\b/
const COOKED_STATE_PATTERN =
  /\b(cuite?s?|grillee?s?|rotie?s?|bouillie?s?|poelee?s?|braisee?s?|frite?s?|vapeur)\b/

/** État de cuisson lu dans un texte replié (nom CIQUAL ou requête). */
export function detectFoodCookingState(text: string): FoodCookingState | null {
  const folded = buildFoodSearchHaystack(text)
  if (RAW_STATE_PATTERN.test(folded)) {
    return 'cru'
  }
  if (COOKED_STATE_PATTERN.test(folded)) {
    return 'cuit'
  }
  return null
}

/** Mots de cuisson tapés dans la requête : servent au classement, pas au motif SQL. */
export function isFoodCookingStateWord(word: string) {
  const folded = buildFoodSearchHaystack(word)
  return RAW_STATE_PATTERN.test(folded) || COOKED_STATE_PATTERN.test(folded)
}

const CIQUAL_REQUESTED_STATE_BONUS = 40

const CIQUAL_SHORT_NAME_BONUS_MAX = 24
const CIQUAL_QUALIFIER_PENALTY_MAX = 10

export function scoreCiqualFoodMatch(name: string, query: string, tokens: string[]) {
  const haystack = buildFoodSearchHaystack(name)
  let score = scoreFoodSearchMatch(haystack, query, tokens, { sourceBoost: 50 })

  const normalizedQuery = normalizeFoodSearchQuery(query)
  const nameLower = buildFoodSearchHaystack(name)

  if (normalizedQuery && nameLower.startsWith(normalizedQuery)) {
    score += 35
  }

  if (
    normalizedQuery &&
    (nameLower.startsWith(`${normalizedQuery},`) ||
      nameLower.startsWith(`${normalizedQuery} `))
  ) {
    score += 25
  }

  const isCooked = /\bcuite?s?\b/.test(nameLower)
  const isRaw = /\bcrue?s?\b/.test(nameLower)
  const requestedState = detectFoodCookingState(normalizedQuery)

  if (requestedState) {
    // « riz cru », « poulet cuit » : l'état tapé l'emporte sur la préférence par défaut.
    const nameState = detectFoodCookingState(nameLower)
    if (nameState === requestedState) {
      score += CIQUAL_REQUESTED_STATE_BONUS
    } else if (nameState) {
      score -= CIQUAL_REQUESTED_STATE_BONUS
    }
  } else {
    const prefersCooked = tokens.length > 0 && COOKED_STAPLE_TOKENS.has(tokens[0]!)
    if (prefersCooked ? isCooked : isRaw) {
      score += 15
    }
  }

  // Nom court = aliment de base (« Riz blanc ») plutôt qu'un plat composé.
  const head = nameLower.split(',')[0]!.trim()
  score += Math.max(0, CIQUAL_SHORT_NAME_BONUS_MAX - head.length)
  // Départage : « Oeuf, cru » avant « Oeuf, blanc (blanc d'oeuf), cru ».
  score -= Math.min(CIQUAL_QUALIFIER_PENALTY_MAX, (nameLower.length - head.length) / 6)

  if (/\b(sauce|préemball|appertis|purée|concentré|jus de)\b/i.test(name)) {
    score -= 20
  }

  return score
}

export function sortFoodSearchByRelevance<T>(
  items: T[],
  query: string,
  tokens: string[],
  getHaystack: (item: T) => string,
  getScore?: (item: T, haystack: string) => number,
) {
  return [...items].sort((left, right) => {
    const leftHaystack = getHaystack(left)
    const rightHaystack = getHaystack(right)
    const rightScore = getScore
      ? getScore(right, rightHaystack)
      : scoreFoodSearchMatch(rightHaystack, query, tokens)
    const leftScore = getScore
      ? getScore(left, leftHaystack)
      : scoreFoodSearchMatch(leftHaystack, query, tokens)
    return rightScore - leftScore
  })
}

export type FoodSearchSortInput = {
  source: string
  name: string
  brand?: string | null
  barcode?: string | null
}

/** Un résultat trouvé via synonyme passe après un résultat qui matche la requête tapée. */
const FOOD_SEARCH_SYNONYM_PENALTY = 10

function scoreFoodSearchItemForQuery(
  item: FoodSearchSortInput,
  query: string,
  tokens: string[],
) {
  const haystack = buildFoodSearchHaystack(item.name, item.brand, item.barcode)

  return item.source === 'ciqual'
    ? scoreCiqualFoodMatch(item.name, query, tokens)
    : scoreFoodSearchMatch(haystack, query, tokens)
}

export function scoreFoodSearchItem(
  item: FoodSearchSortInput,
  query: string,
  tokens: string[],
) {
  let score = scoreFoodSearchItemForQuery(item, query, tokens)

  for (const synonym of expandFoodSearchSynonyms(normalizeFoodSearchQuery(query))) {
    score = Math.max(
      score,
      scoreFoodSearchItemForQuery(item, synonym, extractFoodSearchTokens(synonym)) -
        FOOD_SEARCH_SYNONYM_PENALTY,
    )
  }

  return score
}

/** Départage à score égal : mes aliments → communauté → OFF base → OFF live. */
const FOOD_SEARCH_SOURCE_RANK: Record<string, number> = {
  user: 0,
  community: 1,
  open_food_facts: 2,
  open_food_facts_live: 3,
}

function foodSearchSourceRank(source: string) {
  return FOOD_SEARCH_SOURCE_RANK[source] ?? 4
}

export function sortFoodSearchResultsGrouped<T>(
  items: T[],
  query: string,
  tokens: string[],
  getSortInput: (item: T) => FoodSearchSortInput,
) {
  const ciqualItems: T[] = []
  const otherItems: T[] = []

  for (const item of items) {
    if (getSortInput(item).source === 'ciqual') {
      ciqualItems.push(item)
      continue
    }

    otherItems.push(item)
  }

  const sortGroup = (group: T[]) =>
    [...group].sort((left, right) => {
      const leftInput = getSortInput(left)
      const rightInput = getSortInput(right)
      const scoreDelta =
        scoreFoodSearchItem(rightInput, query, tokens) -
        scoreFoodSearchItem(leftInput, query, tokens)

      if (scoreDelta !== 0) {
        return scoreDelta
      }

      return foodSearchSourceRank(leftInput.source) - foodSearchSourceRank(rightInput.source)
    })

  return [...sortGroup(ciqualItems), ...sortGroup(otherItems)]
}
