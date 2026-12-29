import {
  buildFoodSearchHaystack,
  detectFoodCookingState,
  isGenericCatalogFoodSource,
  type FoodCookingState,
} from '@/lib/nutrition/food-search-tokens'
import type { FoodInsightSource } from '@/lib/nutrition/food-insights'
import type { OffFoodDraft } from '@/lib/nutrition/open-food-facts'
import type { PortionInput } from '@/lib/nutrition/nutrient-math'
import type { Food } from '@/lib/nutrition/types'

/** `community` = aliment `user` créé par un autre utilisateur (ou orphelin). */
export type FoodSearchResultSource = Food['source'] | 'community' | 'open_food_facts_live'

export const COMMUNITY_FOOD_LABEL = 'Ajouté par la communauté'

/** Catalogue générique RCoach : valeurs moyennes, pas l'étiquette d'un produit précis. */
export const RCOACH_FOOD_LABEL = 'Générique RCoach · valeurs moyennes'

export type FoodSearchResult = {
  id: string
  name: string
  brand: string | null
  calories: number
  carbsG: number
  proteinG: number
  fatG: number
  servingSizeG: number
  servingLabel: string
  source: FoodSearchResultSource
  barcode?: string | null
  offProductId?: string | null
  food?: Food
  offDraft?: OffFoodDraft
  quickAddPortion?: PortionInput
  usageBadge?: 'recent' | 'frequent'
}

function toFoodNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function normalizeFoodNutrients(food: Food): Food {
  const servingSizeG = toFoodNumber(food.serving_size_g, 100)

  return {
    ...food,
    calories: toFoodNumber(food.calories),
    carbs_g: toFoodNumber(food.carbs_g),
    protein_g: toFoodNumber(food.protein_g),
    fat_g: toFoodNumber(food.fat_g),
    serving_size_g: servingSizeG > 0 ? servingSizeG : 100,
    serving_label: food.serving_label || '100 g',
  }
}

export function resolveFoodSearchSource(
  food: Pick<Food, 'source'> & { user_id?: string | null },
  currentUserId: string | null | undefined,
): FoodSearchResultSource {
  // `user_id` absent de la sélection GraphQL (ex. favoris) → propriétaire inconnu, pas de badge.
  if (food.source !== 'user' || !currentUserId || food.user_id === undefined) {
    return food.source
  }

  if (food.user_id !== currentUserId) {
    return 'community'
  }

  return food.source
}

export function mapFoodToSearchResult(
  food: Food,
  quickAddPortion?: PortionInput,
  currentUserId?: string | null,
): FoodSearchResult {
  const normalized = normalizeFoodNutrients(food)

  return {
    id: normalized.id,
    name: normalized.name,
    brand: normalized.brand,
    calories: normalized.calories,
    carbsG: normalized.carbs_g,
    proteinG: normalized.protein_g,
    fatG: normalized.fat_g,
    servingSizeG: normalized.serving_size_g,
    servingLabel: normalized.serving_label,
    source: resolveFoodSearchSource(normalized, currentUserId),
    barcode: normalized.barcode,
    offProductId: normalized.off_product_id,
    food: normalized,
    quickAddPortion,
  }
}

export type FoodDisplayName = {
  /** Titre court (« Poulet, filet »). */
  title: string
  /** Précisions affichées sous le titre, ou null. */
  qualifiers: string | null
  /** Puce « Cru » / « Cuit » (CIQUAL uniquement). */
  cookingState: FoodCookingState | null
  /** Nom complet, pour `title` / lecteurs d'écran. */
  fullName: string
}

const DISPLAY_SECOND_SEGMENT_MAX_LENGTH = 14

const XML_ENTITIES: Record<string, string> = {
  '&apos;': "'",
  '&#39;': "'",
  '&quot;': '"',
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
}

/**
 * L'import CIQUAL a stocké des entités XML brutes (« Oeuf d&apos;oie ») : on les décode
 * à l'affichage, sans toucher aux données.
 */
export function decodeFoodNameEntities(name: string) {
  return name.replace(/&(apos|quot|lt|gt|amp|#39);/g, (entity) => XML_ENTITIES[entity] ?? entity)
}

/** « Oeuf cru » (sans virgule) : le mot de cuisson final passe dans la puce. */
const TRAILING_COOKING_WORD_PATTERN = /\s+(crue?s?|cuite?s?)$/i

/** Mentions sans valeur pour choisir (masquées, le nom complet reste accessible). */
const NOISE_SEGMENT_PATTERN =
  /^(sans sel ajoute|aliment moyen|preemballee?s?|prepare a l'avance|standard)$/

/** Segment qui ne dit que l'état de cuisson : déjà porté par la puce. */
const COOKING_ONLY_SEGMENT_PATTERN = /^(crue?s?|cuite?s?)$/

/** Découpe sur les virgules hors parenthèses : « Oeuf, blanc (blanc d'oeuf, cru), cru ». */
function splitTopLevelSegments(name: string) {
  const segments: string[] = []
  let depth = 0
  let current = ''

  for (const char of name) {
    if (char === '(') depth += 1
    if (char === ')') depth = Math.max(0, depth - 1)
    if (char === ',' && depth === 0) {
      segments.push(current.trim())
      current = ''
      continue
    }
    current += char
  }

  segments.push(current.trim())
  return segments.filter(Boolean)
}

/**
 * Noms CIQUAL longs (« Pâtes alimentaires, cuites, sans sel ajouté ») : titre court,
 * précisions en dessous et puce cru/cuit toujours visible. Même format pour le catalogue
 * générique RCoach. Autres sources : nom tel quel.
 */
export function formatFoodDisplayName(
  name: string,
  source: FoodSearchResultSource | string,
): FoodDisplayName {
  const fullName = decodeFoodNameEntities(name.trim())

  if (!isGenericCatalogFoodSource(source)) {
    return { title: fullName, qualifiers: null, cookingState: null, fullName }
  }

  const segments = splitTopLevelSegments(fullName)
  const cookingState = detectFoodCookingState(fullName)
  const kept = segments.filter((segment, index) => {
    if (index === 0) return true
    const folded = buildFoodSearchHaystack(segment)
    return !NOISE_SEGMENT_PATTERN.test(folded) && !COOKING_ONLY_SEGMENT_PATTERN.test(folded)
  })

  const head = kept[0] ?? fullName
  const titleSegments = [
    cookingState && head.includes(' ') ? head.replace(TRAILING_COOKING_WORD_PATTERN, '') : head,
  ]
  // « Poulet, filet » : 2ᵉ segment d'origine, court, qui précise la pièce (pas « sans … »).
  const second = kept[1]
  if (
    second &&
    second === segments[1] &&
    second.length <= DISPLAY_SECOND_SEGMENT_MAX_LENGTH &&
    !second.includes('(') &&
    !/^(sans|non|avec|a|au|aux)\b/i.test(buildFoodSearchHaystack(second))
  ) {
    titleSegments.push(second)
  }

  // « filet sans peau cru » : le « cru » final est déjà dans la puce.
  const rest = kept
    .slice(titleSegments.length)
    .map((segment) =>
      cookingState && segment.includes(' ')
        ? segment.replace(TRAILING_COOKING_WORD_PATTERN, '')
        : segment,
    )

  return {
    title: titleSegments.join(', '),
    qualifiers: rest.length > 0 ? rest.join(', ') : null,
    cookingState,
    fullName,
  }
}

export const FOOD_COOKING_STATE_LABEL: Record<FoodCookingState, string> = {
  cru: 'Cru',
  cuit: 'Cuit',
}

/** Longueur max acceptée par `/app/diet/foods/new?name=` (schéma de la route). */
export const CREATE_FOOD_NAME_MAX_LENGTH = 120

export type CreateFoodPrefill =
  | { mode: 'manual'; name: string }
  | { mode: 'barcode'; barcode: string }

/**
 * Recherche sans résultat → préremplissage de la création : un code-barres (8 à 14
 * chiffres) part en mode code-barres, sinon la requête devient le nom (1ʳᵉ lettre en
 * majuscule). Null si la requête est trop courte pour un nom d'aliment.
 */
export function resolveCreateFoodPrefill(query: string): CreateFoodPrefill | null {
  const trimmed = query.trim().replace(/\s+/g, ' ')
  if (/^\d{8,14}$/.test(trimmed)) {
    return { mode: 'barcode', barcode: trimmed }
  }

  if (trimmed.length < 2) {
    return null
  }

  const name = trimmed.slice(0, CREATE_FOOD_NAME_MAX_LENGTH)
  return { mode: 'manual', name: name.charAt(0).toLocaleUpperCase('fr-FR') + name.slice(1) }
}

/**
 * Aperçu d'un résultat sans fiche en base (OFF en direct) : valeurs pour 100 g, avec les
 * protéines, première info regardée par un athlète.
 */
/**
 * Valeurs d'un résultat sous forme d'aliment, pour l'aperçu de portion d'un résultat
 * Open Food Facts pas encore enregistré : mêmes champs que la fiche créée au moment de
 * l'ajout, donc même portion que le bouton + (revue F8).
 */
export function foodSearchResultPreviewFood(
  result: FoodSearchResult,
): Pick<Food, 'name' | 'calories' | 'carbs_g' | 'protein_g' | 'fat_g' | 'serving_size_g' | 'serving_label'> {
  const servingSizeG = toFoodNumber(result.servingSizeG, 100)
  return {
    name: result.name,
    calories: toFoodNumber(result.calories),
    carbs_g: toFoodNumber(result.carbsG),
    protein_g: toFoodNumber(result.proteinG),
    fat_g: toFoodNumber(result.fatG),
    serving_size_g: servingSizeG > 0 ? servingSizeG : 100,
    serving_label: result.servingLabel || '100 g',
  }
}

/** Valeurs pour les pastilles : fiche en base, sinon produit Open Food Facts en direct. */
export function foodSearchResultInsightSource(result: FoodSearchResult): FoodInsightSource {
  return (
    result.food ?? {
      ...foodSearchResultPreviewFood(result),
      salt_g: result.offDraft?.saltG ?? null,
      sugar_g: result.offDraft?.sugarG ?? null,
      saturated_fat_g: result.offDraft?.saturatedFatG ?? null,
    }
  )
}

export function formatPer100gPreview(result: Pick<FoodSearchResult, 'calories' | 'proteinG'>) {
  const calories = Number(result.calories)
  const proteinG = Number(result.proteinG)
  const parts = ['100 g', `${Number.isFinite(calories) ? Math.round(calories) : 0} kcal`]
  if (Number.isFinite(proteinG) && proteinG > 0) {
    parts.push(`${formatProteinGrams(proteinG)} g prot.`)
  }
  return parts.join(' · ')
}

function formatProteinGrams(value: number) {
  return (Math.round(value * 10) / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}
