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

export function foldFoodSearchText(value: string) {
  return value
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

export function extractFoodSearchTokens(query: string) {
  const normalized = normalizeFoodSearchQuery(query)
  if (!normalized) {
    return []
  }

  const tokens = normalized
    .split(' ')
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

const CIQUAL_SHORT_NAME_BONUS_MAX = 24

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

  const prefersCooked = tokens.length > 0 && COOKED_STAPLE_TOKENS.has(tokens[0]!)
  const isCooked = /\bcuite?s?\b/.test(nameLower)
  const isRaw = /\bcrue?s?\b/.test(nameLower)

  if (prefersCooked ? isCooked : isRaw) {
    score += 15
  }

  // Nom court = aliment de base (« Riz blanc ») plutôt qu'un plat composé.
  const head = nameLower.split(',')[0]!.trim()
  score += Math.max(0, CIQUAL_SHORT_NAME_BONUS_MAX - head.length)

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

export function scoreFoodSearchItem(
  item: FoodSearchSortInput,
  query: string,
  tokens: string[],
) {
  const haystack = buildFoodSearchHaystack(item.name, item.brand, item.barcode)

  return item.source === 'ciqual'
    ? scoreCiqualFoodMatch(item.name, query, tokens)
    : scoreFoodSearchMatch(haystack, query, tokens)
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
