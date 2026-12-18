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

/** « cru » / « cuit » et leurs accords, seuls mots d'état retirés du motif SQL. */
const GENERIC_STATE_WORD_PATTERN = /^(crue?s?|cuite?s?)$/

/**
 * Mots de cuisson tapés dans la requête : servent au classement, pas au motif SQL.
 * Seulement « cru » / « cuit » : « frites », « grillé », « vapeur » ou « rôti » font
 * partie du nom (« pommes frites » ne doit pas devenir `%pomme%`, revue F7).
 */
export function isFoodCookingStateWord(word: string) {
  return GENERIC_STATE_WORD_PATTERN.test(buildFoodSearchHaystack(word).trim())
}

const CIQUAL_REQUESTED_STATE_BONUS = 40

const CIQUAL_SHORT_NAME_BONUS_MAX = 24
const CIQUAL_QUALIFIER_PENALTY_MAX = 10

/** « Flocons d'avoine » et « Flocon d'avoine » comparés au singulier, sans ponctuation. */
function singularizeFoodSearchPhrase(text: string) {
  return text
    .replace(/[^\s',.;/+-]+/g, (word) => singularizeFoodSearchWord(word))
    .replace(/\s*[,.;]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const NAME_EXACT_BONUS = 60
const NAME_PREFIX_BONUS = 35
const NAME_HEAD_WORD_BONUS = 25

/**
 * Pertinence commune à toutes les sources : expression, tokens, puis nom qui commence
 * par la requête ou lui est égal (au singulier : « flocons » = « flocon »).
 */
export function scoreFoodNameMatch(
  name: string,
  haystack: string,
  query: string,
  tokens: string[],
) {
  let score = scoreFoodSearchMatch(haystack, query, tokens)
  const normalizedQuery = normalizeFoodSearchQuery(query)
  if (!normalizedQuery) {
    return score
  }

  const singularQuery = singularizeFoodSearchPhrase(normalizedQuery)
  if (!haystack.includes(normalizedQuery) && singularizeFoodSearchPhrase(haystack).includes(singularQuery)) {
    score += 100
  }

  const singularName = singularizeFoodSearchPhrase(buildFoodSearchHaystack(name))
  if (singularName === singularQuery) {
    score += NAME_EXACT_BONUS
  }
  if (singularName.startsWith(singularQuery)) {
    score += NAME_PREFIX_BONUS
    if (singularName.startsWith(`${singularQuery} `)) {
      score += NAME_HEAD_WORD_BONUS
    }
  }

  return score
}

/**
 * Catalogues génériques (noms « Aliment, précision, état ») : CIQUAL et le catalogue
 * RCoach (aliments du sportif absents de CIQUAL). Même classement, même affichage.
 */
export function isGenericCatalogFoodSource(source: string | null | undefined) {
  return source === 'ciqual' || source === 'rcoach'
}

/** Bonus de source modéré : un nom exact OFF peut passer devant un CIQUAL approximatif. */
const FOOD_SEARCH_SOURCE_BOOST: Record<string, number> = {
  ciqual: 20,
  rcoach: 20,
  user: 15,
  community: 5,
  open_food_facts: 0,
  open_food_facts_live: -5,
}

export function scoreCiqualFoodMatch(name: string, query: string, tokens: string[]) {
  const nameLower = buildFoodSearchHaystack(name)
  let score =
    scoreFoodNameMatch(name, nameLower, query, tokens) + FOOD_SEARCH_SOURCE_BOOST.ciqual!

  const normalizedQuery = normalizeFoodSearchQuery(query)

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
  if (isGenericCatalogFoodSource(item.source)) {
    return scoreCiqualFoodMatch(item.name, query, tokens)
  }

  const haystack = buildFoodSearchHaystack(item.name, item.brand, item.barcode)
  return (
    scoreFoodNameMatch(item.name, haystack, query, tokens) +
    (FOOD_SEARCH_SOURCE_BOOST[item.source] ?? 0)
  )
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

/**
 * Départage à score égal : CIQUAL → générique RCoach → mes aliments → communauté →
 * OFF base → OFF live. Source inconnue (valeur future) : en dernier.
 */
const FOOD_SEARCH_SOURCE_RANK: Record<string, number> = {
  ciqual: 0,
  rcoach: 1,
  user: 2,
  community: 3,
  open_food_facts: 4,
  open_food_facts_live: 5,
}

function foodSearchSourceRank(source: string) {
  return FOOD_SEARCH_SOURCE_RANK[source] ?? 6
}

/**
 * Tri unique toutes sources confondues : le nom exact / qui commence par la requête
 * prime, la source ne donne qu'un bonus modéré (CIQUAL +20, mes aliments +15…) et
 * départage les égalités.
 */
export function sortFoodSearchResults<T>(
  items: T[],
  query: string,
  tokens: string[],
  getSortInput: (item: T) => FoodSearchSortInput,
) {
  return items
    .map((item) => {
      const input = getSortInput(item)
      return { item, input, score: scoreFoodSearchItem(input, query, tokens) }
    })
    .sort(
      (left, right) =>
        right.score - left.score ||
        foodSearchSourceRank(left.input.source) - foodSearchSourceRank(right.input.source),
    )
    .map(({ item }) => item)
}
