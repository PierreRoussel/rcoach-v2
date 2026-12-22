/**
 * Rapprochement des aliments découpés par l'IA avec le catalogue `foods`.
 * Les macros viennent toujours du catalogue ; `estimatedKcal` ne sert qu'au
 * repli « Saisie rapide ». Fonctions pures, la recherche est injectée.
 */
import type { AiMealItem } from '@/lib/nutrition/ai-entry/contract'
import {
  findFoodReference,
  OIL_REFERENCE_KEY,
  referencePortionGrams,
  type FoodReference,
} from '@/lib/nutrition/ai-entry/food-reference'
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

/** Unités où « 1 » désigne bien `unitG` : une tranche de baguette n'est pas une baguette. */
const SLICE_KEYS = new Set([
  'pain',
  'pain_complet',
  'pain_de_mie',
  'jambon_blanc',
  'jambon_cru',
  'saumon_fume',
])
const MEASURED_UNITS = new Set<AiMealItem['unit']>(['g', 'ml', 'cuillere_soupe', 'cuillere_cafe'])

function countedUnitGrams(item: AiMealItem, reference: FoodReference | null) {
  // Produit de marque : sa propre portion (« 1 pot (150 g) ») est plus juste.
  if (!reference?.unitG || item.brand) return null
  if (item.unit === 'unite' || item.unit === 'pot') return reference.unitG
  return item.unit === 'tranche' && SLICE_KEYS.has(reference.key) ? reference.unitG : null
}

function roundVisualGrams(grams: number) {
  const step = grams < 100 ? 5 : 10
  return Math.max(step, Math.round(grams / step) * step)
}

export type ResolvedGrams = GramsEstimate & { unusual: boolean }

/**
 * Grammes d'un aliment : seule fonction de calcul, commune au texte et à la photo.
 * Sans `gramsSource` (ancienne fonction serveur), règle historique inchangée.
 */
export function resolveItemGrams(item: AiMealItem, food: Food | null): ResolvedGrams {
  const reference = findFoodReference(item.foodKey)

  if (item.gramsSource === 'visual') {
    const grams = roundVisualGrams(item.gramsEstimate)
    const unusual = Boolean(
      reference && (grams < reference.portionsG[0] * 0.5 || grams > reference.portionsG[2] * 1.5),
    )
    return { grams, estimated: true, unusual }
  }

  if (item.gramsSource === 'portion') {
    const grams = reference
      ? item.quantity * referencePortionGrams(reference, item.portion)
      : item.gramsEstimate
    return { grams: Math.max(1, Math.round(grams)), estimated: true, unusual: false }
  }

  if (item.gramsSource && !MEASURED_UNITS.has(item.unit)) {
    const unitGrams = countedUnitGrams(item, reference)
    if (unitGrams) {
      return { grams: Math.max(1, Math.round(item.quantity * unitGrams)), estimated: false, unusual: false }
    }
  }

  return { ...estimateItemGrams(item, food), unusual: false }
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

/** Le produit trouvé est bien de la marque citée (« Danone » ↔ « Danone, Activia »). */
function isOfBrand(food: Food | undefined, brand: string) {
  const wanted = normalizeFoodSearchQuery(brand)
  return Boolean(wanted) && normalizeFoodSearchQuery(food?.brand ?? '').includes(wanted)
}

/** Fiches à 0 ou 1 kcal (données manquantes) écartées des alternatives d'un aliment calorique. */
const EMPTY_FOOD_MAX_KCAL = 5
const CALORIC_FOOD_MIN_KCAL = 20

/** Aliment du référentiel en premier, la recherche ne fournit que les alternatives. */
export function rankWithReference(referenceFood: Food, ranked: Food[]): Food[] {
  const caloric = referenceFood.calories > CALORIC_FOOD_MIN_KCAL
  return [
    referenceFood,
    ...ranked.filter(
      (food) => food.id !== referenceFood.id && !(caloric && food.calories < EMPTY_FOOD_MAX_KCAL),
    ),
  ]
}

export function buildAiMealMatch(item: AiMealItem, ranked: Food[], key: string): AiMealMatch {
  const food = ranked[0] ?? null
  const { grams, estimated, unusual } = resolveItemGrams(item, food)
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
    unusualPortion: unusual,
  }
}

/** Kcal d'une saisie rapide : suivent les grammes si l'IA a donné une densité. */
function quickEntryKcal(item: AiMealItem, grams: number) {
  return Math.round(
    item.kcal100Estimate == null ? (item.estimatedKcal ?? 0) : (item.kcal100Estimate * grams) / 100,
  )
}

export function setMatchGrams(match: AiMealMatch, grams: number): AiMealMatch {
  const safe = Number.isFinite(grams) && grams > 0 ? Math.round(grams) : 0
  return {
    ...match,
    grams: safe,
    kcal: match.food
      ? foodKcalForGrams(match.food, safe)
      : match.quickEntry
        ? quickEntryKcal(match.item, safe)
        : match.kcal,
    needsReview: false,
    unusualPortion: false,
  }
}

/** Remplace l'aliment proposé (alternative ou recherche) ; l'ancien rejoint les alternatives. */
export function setMatchFood(match: AiMealMatch, food: Food): AiMealMatch {
  const pool = [match.food, ...match.alternatives].filter(
    (candidate): candidate is Food => Boolean(candidate) && candidate!.id !== food.id,
  )
  const grams = match.food ? match.grams : resolveItemGrams(match.item, food).grams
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
    kcal: quickEntryKcal(match.item, match.grams),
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

const FAT_QUESTION_GROUPS = new Set(['feculent', 'proteine', 'legume'])
const FAT_INCLUDED_GROUPS = new Set(['matiere_grasse', 'plat'])

/** « Huile ou beurre ajouté ? » : plat à cuisiner sans aucune matière grasse reconnue. */
export function shouldAskAddedFat(matches: AiMealMatch[]) {
  const groups = matches
    .filter((match) => match.selected)
    .flatMap((match) => findFoodReference(match.item.foodKey)?.group ?? [])
  return (
    groups.some((group) => FAT_QUESTION_GROUPS.has(group)) &&
    !groups.some((group) => FAT_INCLUDED_GROUPS.has(group))
  )
}

export const ADDED_FAT_OPTIONS = [
  { label: '1 c. à café', grams: 5 },
  { label: '1 c. à soupe', grams: 14 },
] as const

const OIL_KCAL_100 = 900

/** Ligne d'huile ajoutée depuis la revue, sans appel IA. */
export function buildAddedFatMatch(grams: number, oil: Food | null): AiMealMatch {
  const match = buildAiMealMatch(
    {
      label: 'huile ajoutée',
      quantity: grams,
      unit: 'g',
      gramsEstimate: grams,
      searchQuery: "huile d'olive",
      confidence: 1,
      estimatedKcal: null,
      foodKey: OIL_REFERENCE_KEY,
      gramsSource: 'explicit',
      portion: null,
      kcal100Estimate: OIL_KCAL_100,
    },
    oil ? [oil] : [],
    'added-fat',
  )
  return oil ? match : setMatchQuickEntry(match)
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

/** Charge en une requête les aliments du référentiel, indexés par clé. */
export type ReferenceFoodsLoader = (references: FoodReference[]) => Promise<Map<string, Food>>

export async function loadItemReferenceFoods(items: AiMealItem[], load?: ReferenceFoodsLoader) {
  const references = new Map<string, FoodReference>()
  for (const item of items) {
    const reference = findFoodReference(item.foodKey)
    if (reference) references.set(reference.key, reference)
  }
  if (!load || references.size === 0) return new Map<string, Food>()
  // L'huile est chargée en même temps : la question sur la matière grasse n'attend rien.
  const oil = findFoodReference(OIL_REFERENCE_KEY)
  if (oil) references.set(oil.key, oil)
  // Serveur pas encore à jour ou erreur réseau : repli sur la recherche, sans bloquer.
  return load([...references.values()]).catch(() => new Map<string, Food>())
}

/** Cherche chaque aliment dans le catalogue et construit les lignes de revue. */
export async function matchAiMealItems(
  items: AiMealItem[],
  options: {
    search: FoodSearchFn
    personal: PersonalFoodSearchCandidate[]
    userId?: string | null
    referenceFoods?: Map<string, Food>
  },
): Promise<AiMealMatch[]> {
  return mapWithConcurrency(items, SEARCH_CONCURRENCY, async (item, index) => {
    const key = `${index}-${item.searchQuery}`
    const reference = findFoodReference(item.foodKey)
    const referenceFood = reference ? options.referenceFoods?.get(reference.key) : undefined
    // Marque citée ou lisible : recherche du produit, l'aliment générique sert de repli.
    const query = item.brand ? item.searchQuery : (reference?.canonicalQuery ?? item.searchQuery)
    const foods = await options.search(query).catch(() => [])
    const ranked = rankFoodsForItem({ searchQuery: query }, foods, options.personal, options.userId)
    const useReference = referenceFood && !(item.brand && isOfBrand(ranked[0], item.brand))
    return buildAiMealMatch(item, useReference ? rankWithReference(referenceFood, ranked) : ranked, key)
  })
}
