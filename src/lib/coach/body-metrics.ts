import { addDays, addMonths, format, startOfMonth, subDays, subMonths } from 'date-fns'
import { fr } from 'date-fns/locale'

import { dailyKcal, dailyWeight } from '@/lib/nutrition/adaptive-tdee'
import { calculateBmr } from '@/lib/nutrition/tdee'

import { dateKey, type InsightMeal, type InsightWeight } from './client-insights'

// Estimation du maintien : implémentation partagée coach / athlète.
export {
  dailyKcal,
  dailyWeight,
  estimateMaintenance,
  intakeForWeeklyChange,
  KCAL_PER_KG,
  pearson,
  TDEE_CONFIDENCE_LABELS,
  TDEE_MIN_LOGGED_DAYS,
  TDEE_MIN_WEIGH_INS,
  TDEE_MIN_WEIGH_SPAN_DAYS,
  TDEE_WINDOW_DAYS,
  weeklyIntakeWeightCorrelation,
  type TdeeConfidence,
  type TdeeEstimate,
} from '@/lib/nutrition/adaptive-tdee'

/**
 * Diète × poids : séries agrégées (semaine / mois / année) et estimation du
 * maintien calorique par bilan énergétique (`@/lib/nutrition/adaptive-tdee`).
 *
 * Règle commune : un jour à 0 kcal n'est pas un jour de jeûne mais un jour non
 * rempli. Il est exclu de toutes les moyennes et de toutes les estimations.
 */

// ---------------------------------------------------------------------------
// Séries pour le graphique
// ---------------------------------------------------------------------------

export type BodyRange = 'week' | 'month' | 'year'

export const BODY_RANGE_LABELS: Record<BodyRange, string> = {
  week: 'Semaine',
  month: 'Mois',
  year: 'Année',
}

export type BodyBucket = {
  key: string
  /** Libellé court de l'axe X. */
  label: string
  /** Libellé complet (infobulle). */
  title: string
  /** Moyenne kcal/jour sur les jours saisis du bucket, null si aucun. */
  kcal: number | null
  /** Nombre de jours saisis dans le bucket. */
  loggedDays: number
  /** Nombre de jours du bucket (jours futurs exclus). */
  days: number
  /** Poids moyen du bucket, null si aucune pesée. */
  weight: number | null
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null
}

function bucketFor(
  key: string,
  label: string,
  title: string,
  dayKeys: string[],
  kcal: Map<string, number>,
  weight: Map<string, number>,
): BodyBucket {
  const kcalValues = dayKeys.map((d) => kcal.get(d)).filter((v): v is number => v != null)
  const weightValues = dayKeys.map((d) => weight.get(d)).filter((v): v is number => v != null)
  const avgKcal = mean(kcalValues)
  return {
    key,
    label,
    title,
    kcal: avgKcal == null ? null : Math.round(avgKcal),
    loggedDays: kcalValues.length,
    days: dayKeys.length,
    weight: mean(weightValues),
  }
}

/**
 * Semaine : 7 jours. Mois : 30 jours. Année : 12 mois calendaires (moyennes).
 * Chaque bucket porte la moyenne kcal/jour des jours saisis et le poids moyen.
 */
export function buildBodySeries(
  meals: InsightMeal[],
  weights: InsightWeight[],
  range: BodyRange,
  now = new Date(),
): BodyBucket[] {
  const kcal = dailyKcal(meals)
  const weight = dailyWeight(weights)
  if (range === 'year') {
    const buckets: BodyBucket[] = []
    const today = dateKey(now)
    for (let index = 11; index >= 0; index -= 1) {
      const start = startOfMonth(subMonths(now, index))
      const end = addMonths(start, 1)
      const keys: string[] = []
      for (let d = start; d < end; d = addDays(d, 1)) {
        const key = dateKey(d)
        if (key > today) break
        keys.push(key)
      }
      buckets.push(
        bucketFor(
          dateKey(start),
          format(start, 'MMM', { locale: fr }).replace('.', ''),
          format(start, 'MMMM yyyy', { locale: fr }),
          keys,
          kcal,
          weight,
        ),
      )
    }
    return buckets
  }
  const length = range === 'week' ? 7 : 30
  const buckets: BodyBucket[] = []
  for (let index = length - 1; index >= 0; index -= 1) {
    const day = subDays(now, index)
    const key = dateKey(day)
    buckets.push(
      bucketFor(
        key,
        range === 'week' ? format(day, 'EEE d', { locale: fr }) : format(day, 'd', { locale: fr }),
        format(day, 'EEEE d MMMM', { locale: fr }),
        [key],
        kcal,
        weight,
      ),
    )
  }
  return buckets
}

// ---------------------------------------------------------------------------
// Métabolisme de base (Mifflin-St Jeor)
// ---------------------------------------------------------------------------

export type BmrEstimate =
  | { status: 'ok'; bmr: number; sex: 'male' | 'female'; age: number; heightCm: number; weightKg: number }
  | { status: 'missing'; missing: string[] }

export function estimateBmr(input: {
  sex: 'male' | 'female' | null | undefined
  age: number | null | undefined
  heightCm: number | null | undefined
  weightKg: number | null | undefined
}): BmrEstimate {
  const missing: string[] = []
  if (input.sex !== 'male' && input.sex !== 'female') missing.push('sexe')
  if (!input.age || input.age <= 0) missing.push('âge')
  if (!input.heightCm || input.heightCm <= 0) missing.push('taille')
  if (!input.weightKg || input.weightKg <= 0) missing.push('poids')
  if (missing.length) return { status: 'missing', missing }
  const values = {
    sex: input.sex as 'male' | 'female',
    age: input.age!,
    heightCm: Number(input.heightCm),
    weightKg: input.weightKg!,
  }
  return { status: 'ok', bmr: Math.round(calculateBmr(values)), ...values }
}
