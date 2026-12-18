import { KCAL_PER_KG } from '@/lib/nutrition/adaptive-tdee'
import { calculateBmi } from '@/lib/nutrition/body-fat'
import type { NutritionSex } from '@/lib/nutrition/types'

/**
 * Garde-fous de santé des objectifs (SPEC-LEGAL-004). Seul endroit où vivent
 * les seuils : planchers caloriques, rythme de perte maximal et seuil d'IMC.
 * Les calculs de RCoach sont des estimations, pas une prescription : ces bornes
 * empêchent l'application de proposer une cible déraisonnable.
 */

/** Apport calorique quotidien minimal proposé, selon le sexe. */
export const CALORIE_FLOOR_BY_SEX: Record<NutritionSex, number> = {
  female: 1200,
  male: 1500,
}

/** Sexe inconnu : on retient le plancher le plus prudent (le plus haut). */
export const CALORIE_FLOOR_UNKNOWN_SEX = Math.max(...Object.values(CALORIE_FLOOR_BY_SEX))

/** Perte de poids visée au plus 1 % du poids par semaine. */
export const MAX_WEEKLY_LOSS_RATIO = 0.01

/** IMC sous lequel l'OMS parle d'insuffisance pondérale. */
export const BMI_UNDERWEIGHT_THRESHOLD = 18.5

export const HEALTH_PROFESSIONAL_REFERRAL =
  'Pour un objectif adapté, parlez-en à un professionnel de santé (médecin ou diététicien).'

export function calorieFloorForSex(sex: NutritionSex | null | undefined) {
  return sex ? CALORIE_FLOOR_BY_SEX[sex] : CALORIE_FLOOR_UNKNOWN_SEX
}

/** Perte hebdomadaire maximale (kg) pour ce poids. */
export function maxWeeklyLossKg(weightKg: number) {
  return Math.max(0, weightKg) * MAX_WEEKLY_LOSS_RATIO
}

/** Déficit quotidien maximal (kcal) correspondant à 1 % du poids par semaine. */
export function maxDailyDeficitKcal(weightKg: number) {
  return Math.floor((maxWeeklyLossKg(weightKg) * KCAL_PER_KG) / 7)
}

/**
 * Borne une cible calorique : jamais sous le plancher du sexe, jamais un déficit
 * qui ferait perdre plus de 1 % du poids par semaine.
 */
export function applyCalorieHealthGuards(input: {
  calories: number
  tdee: number
  weightKg: number
  sex: NutritionSex | null | undefined
}) {
  const floor = calorieFloorForSex(input.sex)
  const paceMin = Number.isFinite(input.weightKg) && input.weightKg > 0
    ? input.tdee - maxDailyDeficitKcal(input.weightKg)
    : -Infinity
  return Math.round(Math.max(input.calories, floor, paceMin))
}

/** Rythme hebdomadaire borné : une perte ne dépasse jamais 1 % du poids. */
export function boundWeeklyRateKg(weeklyRateKg: number, weightKg: number) {
  if (weeklyRateKg >= 0 || !Number.isFinite(weightKg) || weightKg <= 0) {
    return weeklyRateKg
  }
  return Math.max(weeklyRateKg, -maxWeeklyLossKg(weightKg))
}

/** Poids correspondant au seuil d'insuffisance pondérale pour cette taille. */
export function minHealthyWeightKg(heightCm: number) {
  const heightM = heightCm / 100
  return Math.ceil(BMI_UNDERWEIGHT_THRESHOLD * heightM * heightM * 10) / 10
}

function formatKg(value: number) {
  return `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0kg`
}

export type WeightGoalHealthCheck =
  | { status: 'ok' }
  | {
      status: 'underweight'
      /** L'IMC actuel est déjà sous 18,5, ou c'est la cible qui le ferait passer dessous. */
      reason: 'current' | 'target'
      minHealthyWeightKg: number
      message: string
    }

/**
 * Un objectif de perte qui mène (ou part) sous un IMC de 18,5 n'est pas proposé.
 * Prise de masse et maintien ne sont jamais bloqués.
 */
export function checkWeightGoalHealth(input: {
  currentKg: number
  targetKg: number
  heightCm: number | null | undefined
}): WeightGoalHealthCheck {
  const { currentKg, targetKg, heightCm } = input
  if (heightCm == null || !(heightCm > 0) || !(targetKg > 0) || !(currentKg > 0)) {
    return { status: 'ok' }
  }
  if (targetKg >= currentKg) return { status: 'ok' }

  const minKg = minHealthyWeightKg(heightCm)
  if (calculateBmi(currentKg, heightCm) < BMI_UNDERWEIGHT_THRESHOLD) {
    return {
      status: 'underweight',
      reason: 'current',
      minHealthyWeightKg: minKg,
      message: `Votre poids actuel se situe déjà dans la zone d’insuffisance pondérale (IMC sous ${formatBmi(BMI_UNDERWEIGHT_THRESHOLD)}) : RCoach ne propose pas d’objectif de perte de poids. ${HEALTH_PROFESSIONAL_REFERRAL}`,
    }
  }
  if (calculateBmi(targetKg, heightCm) < BMI_UNDERWEIGHT_THRESHOLD) {
    return {
      status: 'underweight',
      reason: 'target',
      minHealthyWeightKg: minKg,
      message: `Ce poids cible correspond à un IMC sous ${formatBmi(BMI_UNDERWEIGHT_THRESHOLD)} (insuffisance pondérale). Pour votre taille, RCoach propose une cible d’au moins ${formatKg(minKg)}. ${HEALTH_PROFESSIONAL_REFERRAL}`,
    }
  }
  return { status: 'ok' }
}

function formatBmi(value: number) {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}

export type CalorieTargetWarning = 'below_floor' | 'loss_too_fast'

/**
 * Avertissements sur une cible saisie à la main : on prévient sans bloquer
 * (la cible a pu être fixée avec un professionnel ou un coach). Le renvoi vers
 * un professionnel (`HEALTH_PROFESSIONAL_REFERRAL`) est affiché une seule fois.
 */
export function calorieTargetWarnings(input: {
  calories: number
  tdee: number
  weightKg: number
  sex: NutritionSex | null | undefined
}): Array<{ kind: CalorieTargetWarning; message: string }> {
  const { calories, tdee, weightKg, sex } = input
  if (!Number.isFinite(calories) || calories <= 0) return []
  const warnings: Array<{ kind: CalorieTargetWarning; message: string }> = []
  const floor = calorieFloorForSex(sex)
  if (calories < floor) {
    warnings.push({
      kind: 'below_floor',
      message: `Cet objectif est inférieur à ${floor.toLocaleString('fr-FR')}\u00a0kcal par jour, le minimum que RCoach propose${sex ? '' : ' quand le sexe n’est pas renseigné'}.`,
    })
  }
  if (Number.isFinite(weightKg) && weightKg > 0 && tdee - calories > maxDailyDeficitKcal(weightKg)) {
    const weeklyKg = ((tdee - calories) * 7) / KCAL_PER_KG
    warnings.push({
      kind: 'loss_too_fast',
      message: `Ce déficit ferait perdre environ ${formatKg(Math.round(weeklyKg * 10) / 10)} par semaine, plus de 1\u00a0% de votre poids (${formatKg(Math.round(maxWeeklyLossKg(weightKg) * 10) / 10)}). Une perte plus progressive est plus facile à tenir.`,
    })
  }
  return warnings
}
