import { SATURATED_FAT_HIGH_PER_100G } from '@/lib/nutrition/food-nutrient-quality'
import { buildFoodSearchHaystack } from '@/lib/nutrition/food-search-tokens'
import type { Food } from '@/lib/nutrition/types'

/**
 * Pastilles « bonne source de protéines », « peu calorique »… déduites des valeurs pour
 * 100 g de la fiche. Une valeur inconnue (null) ne donne jamais de pastille.
 *
 * Seuils repris quand ils existent :
 * - annexe du règlement (CE) 1924/2006 : protéines ≥ 20 % de l'énergie, énergie
 *   ≤ 40 kcal (20 kcal pour une boisson), graisses insaturées ≥ 70 % des graisses ;
 * - repères « high » de l'étiquetage britannique (FSA) : sucres > 22,5 g, sel > 1,5 g,
 *   graisses saturées > 5 g ; pour une boisson, sucres > 13,5 g par portion.
 * Le reste (minimum de protéines, glucides) est un choix RCoach.
 */

export type FoodInsightId =
  | 'protein'
  | 'carbs'
  | 'good-fats'
  | 'low-calorie'
  | 'sugar'
  | 'saturated-fat'
  | 'salt'

export type FoodInsight = {
  id: FoodInsightId
  label: string
  /** Version courte, pour les lignes étroites d'un repas. */
  shortLabel: string
  /** `positive` : atout de l'aliment ; `neutral` : simple point à connaître. */
  tone: 'positive' | 'neutral'
}

export type FoodInsightSource = Pick<
  Food,
  | 'name'
  | 'calories'
  | 'carbs_g'
  | 'protein_g'
  | 'fat_g'
  | 'salt_g'
  | 'sugar_g'
  | 'saturated_fat_g'
  | 'serving_label'
>

const INSIGHTS: Record<FoodInsightId, FoodInsight> = {
  protein: { id: 'protein', label: 'Bonne source de protéines', shortLabel: 'Protéines', tone: 'positive' },
  carbs: { id: 'carbs', label: 'Bonne source de glucides', shortLabel: 'Glucides', tone: 'positive' },
  'good-fats': { id: 'good-fats', label: 'Riche en bonnes graisses', shortLabel: 'Bonnes graisses', tone: 'positive' },
  'low-calorie': { id: 'low-calorie', label: 'Peu calorique', shortLabel: 'Peu calorique', tone: 'positive' },
  sugar: { id: 'sugar', label: 'Riche en sucres', shortLabel: 'Sucré', tone: 'neutral' },
  'saturated-fat': { id: 'saturated-fat', label: 'Riche en gras saturés', shortLabel: 'Gras saturés', tone: 'neutral' },
  salt: { id: 'salt', label: 'Riche en sel', shortLabel: 'Salé', tone: 'neutral' },
}

const PROTEIN_MIN_ENERGY_SHARE = 0.2
/** Sans ce minimum, la salade et les épinards seraient de « bonnes sources ». */
const PROTEIN_MIN_G = 7
/** Sauce soja, bouillon : riches en protéines sur le papier, dosés à la cuillère. */
const PROTEIN_MAX_SALT_G = 6

const CARBS_MIN_ENERGY_SHARE = 0.6
const CARBS_MIN_G = 20
/** Féculents, pas confiseries : les sucres restent une petite part des glucides. */
const CARBS_MAX_SUGAR_SHARE = 0.15
/** Énergie bien plus basse que 4 kcal/g : polyols (bonbons sans sucres), pas de l'amidon. */
const CARBS_MIN_DECLARED_ENERGY_SHARE = 0.85

const GOOD_FATS_MIN_G = 10
/** 25 % et non 30 % : le reste des lipides n'est pas entièrement insaturé (glycérol). */
const GOOD_FATS_MAX_SATURATED_SHARE = 0.25
/** Écarte mayonnaise, olives en saumure et fruits à coque salés. */
const GOOD_FATS_MAX_SALT_G = 0.3
/** Huiles : le sel, souvent absent de l'étiquette, ne compte pas. */
const PURE_FAT_MIN_G = 90

const LOW_CALORIE_MAX_KCAL = 40
const LOW_CALORIE_DRINK_MAX_KCAL = 20

const SUGAR_HIGH_G = 22.5
/** 13,5 g par portion, pour un verre de 200 ml. */
const SUGAR_HIGH_DRINK_G = 6.75
const SALT_HIGH_G = 1.5

/** Au-delà, la fiche est mal saisie (marge pour les arrondis d'étiquette). */
const MACROS_MAX_G = 105

const DRINK_NAME_PATTERN =
  /^(boissons?|jus|sodas?|colas?|coca|pepsi|limonade|nectar|smoothie|sirop|the|cafe|infusion|eau|lait|biere|cidre|vin)\b/
const DRINK_SERVING_PATTERN = /(\d\s*|\b)(ml|cl)\b|\b(verre|canette|bouteille)\b/

function isDrink(food: FoodInsightSource) {
  return (
    DRINK_NAME_PATTERN.test(buildFoodSearchHaystack(food.name)) ||
    DRINK_SERVING_PATTERN.test(food.serving_label.toLowerCase())
  )
}

function toNumberOrNull(value: number | null | undefined) {
  if (value == null) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

/** Pastilles de l'aliment, les atouts d'abord. */
export function getFoodInsights(food: FoodInsightSource): FoodInsight[] {
  const calories = toNumberOrNull(food.calories)
  const carbs = toNumberOrNull(food.carbs_g)
  const protein = toNumberOrNull(food.protein_g)
  const fat = toNumberOrNull(food.fat_g)

  // 0 kcal : eau, ou énergie manquante sur la fiche. Dans le doute, rien.
  if (!calories || carbs == null || protein == null || fat == null) return []
  if (carbs + protein + fat > MACROS_MAX_G) return []

  const sugar = toNumberOrNull(food.sugar_g)
  const saturatedFat = toNumberOrNull(food.saturated_fat_g)
  const salt = toNumberOrNull(food.salt_g)
  const drink = isDrink(food)
  // Énergie sous-déclarée : les macros font foi, pour ne pas inventer un atout.
  const energy = Math.max(calories, carbs * 4 + protein * 4 + fat * 9)

  const highSaturatedFat = saturatedFat != null && saturatedFat > SATURATED_FAT_HIGH_PER_100G
  const highSalt = salt != null && salt > SALT_HIGH_G

  const ids: FoodInsightId[] = []

  if (
    protein >= PROTEIN_MIN_G &&
    (protein * 4) / energy >= PROTEIN_MIN_ENERGY_SHARE &&
    (salt == null || salt <= PROTEIN_MAX_SALT_G) &&
    // Merguez, saucisson : gras saturés et sel élevés ensemble, on ne les met pas en avant.
    !(highSaturatedFat && highSalt)
  ) {
    ids.push('protein')
  }
  if (
    carbs >= CARBS_MIN_G &&
    (carbs * 4) / energy >= CARBS_MIN_ENERGY_SHARE &&
    sugar != null &&
    sugar / carbs <= CARBS_MAX_SUGAR_SHARE &&
    calories / energy >= CARBS_MIN_DECLARED_ENERGY_SHARE &&
    !highSaturatedFat &&
    !highSalt
  ) {
    ids.push('carbs')
  }
  if (
    fat >= GOOD_FATS_MIN_G &&
    // Écarte chips, frites et biscuits : gras insaturés, mais surtout des glucides.
    carbs <= fat &&
    saturatedFat != null &&
    saturatedFat / fat <= GOOD_FATS_MAX_SATURATED_SHARE &&
    (fat >= PURE_FAT_MIN_G || (salt != null && salt <= GOOD_FATS_MAX_SALT_G))
  ) {
    ids.push('good-fats')
  }
  if (energy <= (drink ? LOW_CALORIE_DRINK_MAX_KCAL : LOW_CALORIE_MAX_KCAL)) {
    ids.push('low-calorie')
  }

  if (sugar != null && sugar > (drink ? SUGAR_HIGH_DRINK_G : SUGAR_HIGH_G)) {
    ids.push('sugar')
  }
  if (highSaturatedFat && !ids.includes('good-fats')) {
    ids.push('saturated-fat')
  }
  if (highSalt) {
    ids.push('salt')
  }

  return ids.map((id) => INSIGHTS[id])
}
