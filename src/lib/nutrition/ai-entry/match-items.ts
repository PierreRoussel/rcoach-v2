/**
 * Rapprochement des aliments découpés par l'IA avec le catalogue `foods`.
 * Les macros viennent toujours du catalogue ; `estimatedKcal` ne sert qu'au
 * repli « Saisie rapide ». Fonctions pures, la recherche est injectée.
 */
import type { AiMealItem } from '@/lib/nutrition/ai-entry/contract'
import type { AiMealMatch } from '@/lib/nutrition/ai-entry/types'
import { mapFoodToSearchResult } from '@/lib/nutrition/food-search-result'
import {
  buildFoodSearchHaystack,
  extractFoodSearchTokens,
  matchesAllFoodSearchTokens,
  normalizeFoodSearchQuery,
  scoreFoodSearchItem,
} from '@/lib/nutrition/food-search-tokens'
import { scaleNutrientsPer100g } from '@/lib/nutrition/nutrient-math'
import {
  mergePersonalFoodsIntoSearchResults,
  type PersonalFoodSearchCandidate,
} from '@/lib/nutrition/personal-food-search'
import type { Food } from '@/lib/nutrition/types'

export const AI_MEAL_LOW_CONFIDENCE = 0.5
export const AI_MEAL_ALTERNATIVES = 3
const SEARCH_CONCURRENCY = 4

const SPOON_GRAMS = { cuillere_soupe: 15, cuillere_cafe: 5 } as const
/** Densités : 1 ml = 1 g, sauf huiles. */
const OIL_DENSITY = 0.92
const BRAND_MATCH_BONUS = 200
/** « blanc de poulet » : un aliment qui contient tous les mots bat « Riz blanc ». */
const ALL_TOKENS_BONUS = 150

const SOURCE_TIEBREAK: Record<string, number> = {
  user: 0,
  ciqual: 1,
  rcoach: 1,
  community: 2,
  open_food_facts: 3,
}

function isOil(...texts: Array<string | null | undefined>) {
  return texts.some((text) => /\bhuile\b/.test(normalizeFoodSearchQuery(text ?? '')))
}

/** Portion réelle (« 1 pot (125 g) ») et pas la base 100 g par défaut. */
function hasRealServing(food: Pick<Food, 'serving_size_g' | 'serving_label'>) {
  const size = Number(food.serving_size_g)
  if (!Number.isFinite(size) || size <= 0) return false
  return !/^\s*100\s*(g|ml)\s*$/i.test(food.serving_label ?? '') && (size !== 100 || Boolean(food.serving_label))
}

export type GramsEstimate = { grams: number; estimated: boolean }

/** Convertit la quantité IA en grammes : unité exacte, portion de l'aliment, sinon estimation IA. */
export function estimateItemGrams(item: AiMealItem, food: Food | null): GramsEstimate {
  const density = isOil(item.searchQuery, item.label, food?.name) ? OIL_DENSITY : 1
  let grams: number
  let estimated = false

  switch (item.unit) {
    case 'g':
      grams = item.quantity
      break
    case 'ml':
      grams = item.quantity * density
      break
    case 'cuillere_soupe':
    case 'cuillere_cafe':
      grams = item.quantity * SPOON_GRAMS[item.unit] * density
      break
    case 'unite':
    case 'pot':
    case 'tranche':
    case 'portion':
      if (food && hasRealServing(food)) {
        grams = item.quantity * Number(food.serving_size_g)
      } else {
        grams = item.gramsEstimate
        estimated = true
      }
      break
    default:
      grams = item.gramsEstimate
      estimated = true
  }

  return { grams: Math.max(1, Math.round(grams)), estimated }
}

export function foodKcalForGrams(food: Food, grams: number) {
  return scaleNutrientsPer100g(food, { mode: 'grams', quantityG: grams }).calories
}

function brandBonus(food: Food, query: string) {
  if (!food.brand) return 0
  const brand = normalizeFoodSearchQuery(food.brand)
  return brand && buildFoodSearchHaystack(query).includes(brand) ? BRAND_MATCH_BONUS : 0
}

/**
 * Classe les candidats pour un aliment : aliments récents / fréquents de
 * l'utilisateur d'abord, puis pertinence (CIQUAL favorisé, marque citée → OFF).
 */
export function rankFoodsForItem(
  item: Pick<AiMealItem, 'searchQuery'>,
  foods: Food[],
  personal: PersonalFoodSearchCandidate[],
  userId?: string | null,
): Food[] {
  const query = item.searchQuery
  const tokens = extractFoodSearchTokens(query)
  const scored = foods
    .map((food, index) => {
      const result = mapFoodToSearchResult(food, undefined, userId)
      const score =
        scoreFoodSearchItem(
          { source: result.source, name: result.name, brand: result.brand, barcode: result.barcode },
          query,
          tokens,
        ) +
        brandBonus(food, query) +
        (tokens.length > 1 &&
        matchesAllFoodSearchTokens(buildFoodSearchHaystack(food.name, food.brand), tokens)
          ? ALL_TOKENS_BONUS
          : 0)
      return { result, score, index }
    })
    .sort(
      (left, right) =>
        right.score - left.score ||
        (SOURCE_TIEBREAK[left.result.source] ?? 9) - (SOURCE_TIEBREAK[right.result.source] ?? 9) ||
        left.index - right.index,
    )
    .map(({ result }) => result)

  return mergePersonalFoodsIntoSearchResults(scored, query, personal).flatMap((result) =>
    result.food ? [result.food] : [],
  )
}

export function buildAiMealMatch(item: AiMealItem, ranked: Food[], key: string): AiMealMatch {
  const food = ranked[0] ?? null
  const { grams, estimated } = estimateItemGrams(item, food)
  return {
    key,
    item,
    food,
    alternatives: ranked.slice(1, 1 + AI_MEAL_ALTERNATIVES),
    grams,
    kcal: food ? foodKcalForGrams(food, grams) : 0,
    needsReview: item.confidence < AI_MEAL_LOW_CONFIDENCE || estimated,
    selected: Boolean(food),
    quickEntry: false,
  }
}

export function setMatchGrams(match: AiMealMatch, grams: number): AiMealMatch {
  const safe = Number.isFinite(grams) && grams > 0 ? Math.round(grams) : 0
  return {
    ...match,
    grams: safe,
    kcal: match.food ? foodKcalForGrams(match.food, safe) : match.kcal,
    needsReview: false,
  }
}

/** Remplace l'aliment proposé (alternative ou recherche) ; l'ancien rejoint les alternatives. */
export function setMatchFood(match: AiMealMatch, food: Food): AiMealMatch {
  const pool = [match.food, ...match.alternatives].filter(
    (candidate): candidate is Food => Boolean(candidate) && candidate!.id !== food.id,
  )
  const grams = match.food ? match.grams : estimateItemGrams(match.item, food).grams
  return {
    ...match,
    food,
    alternatives: pool.slice(0, AI_MEAL_ALTERNATIVES),
    grams,
    kcal: foodKcalForGrams(food, grams),
    selected: true,
    quickEntry: false,
  }
}

/** Repli sans correspondance : entrée rapide avec les kcal estimées par l'IA. */
export function setMatchQuickEntry(match: AiMealMatch): AiMealMatch {
  return {
    ...match,
    food: null,
    kcal: Math.round(match.item.estimatedKcal ?? 0),
    selected: true,
    quickEntry: true,
  }
}

export function summarizeAiMealMatches(matches: AiMealMatch[]) {
  const selected = matches.filter((match) => match.selected && (match.food || match.quickEntry))
  return {
    count: selected.length,
    kcal: Math.round(selected.reduce((total, match) => total + match.kcal, 0)),
  }
}

export type FoodSearchFn = (query: string) => Promise<Food[]>

async function mapWithConcurrency<T, R>(items: T[], limit: number, run: (item: T, index: number) => Promise<R>) {
  const results = new Array<R>(items.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await run(items[index]!, index)
    }
  })
  await Promise.all(workers)
  return results
}

/** Cherche chaque aliment dans le catalogue et construit les lignes de revue. */
export async function matchAiMealItems(
  items: AiMealItem[],
  options: { search: FoodSearchFn; personal: PersonalFoodSearchCandidate[]; userId?: string | null },
): Promise<AiMealMatch[]> {
  return mapWithConcurrency(items, SEARCH_CONCURRENCY, async (item, index) => {
    const foods = await options.search(item.searchQuery).catch(() => [])
    const ranked = rankFoodsForItem(item, foods, options.personal, options.userId)
    return buildAiMealMatch(item, ranked, `${index}-${item.searchQuery}`)
  })
}
