import { addDays as addDaysToDate, differenceInCalendarDays, parseISO } from 'date-fns'

import {
  estimateMaintenance,
  intakeForWeeklyChange,
  weeklyChangeForIntake,
  type IntakeEntry,
  type TdeeConfidence,
  type WeighInEntry,
} from '@/lib/nutrition/adaptive-tdee'
import { boundWeeklyRateKg, calorieFloorForSex } from '@/lib/nutrition/health-guards'
import type { NutritionGoal, NutritionSex } from '@/lib/nutrition/types'

import { CALORIE_SUGGESTION_THRESHOLD, isWeightGoalReached, type WeightGoal } from './weight-goal'

/**
 * Objectif calorique adaptatif (athlète) : à partir de la dépense observée
 * (`estimateMaintenance`, partagée avec la fiche client coach), propose une
 * nouvelle cible. Rien n'est appliqué automatiquement : l'athlète accepte ou
 * ignore, et une décision met la carte en pause une semaine.
 */

/** Fenêtre d'observation : 3 semaines. */
export const ADAPTIVE_WINDOW_DAYS = 21
/** Jours de diète complets nécessaires dans la fenêtre. */
export const ADAPTIVE_MIN_LOGGED_DAYS = 14
/** Pesées nécessaires dans la fenêtre. */
export const ADAPTIVE_MIN_WEIGH_INS = 4
/** Écart minimal entre la première et la dernière pesée. */
export const ADAPTIVE_MIN_WEIGH_SPAN_DAYS = 10
/** Variation maximale d'une proposition à la suivante (part de la cible actuelle). */
export const ADAPTIVE_MAX_WEEKLY_CHANGE_RATIO = 0.1
/** Variation maximale absolue d'une proposition à la suivante (kcal/j). */
export const ADAPTIVE_MAX_STEP_KCAL = 150
/** Une dépense estimée hors de cette plage signale un journal incomplet ou des pesées incohérentes. */
export const ADAPTIVE_PLAUSIBLE_MAINTENANCE = { min: 1200, max: 5500 } as const
/** Pause après « Accepter » ou « Ignorer » : une proposition par semaine au plus. */
export const ADAPTIVE_COOLDOWN_DAYS = 7

/** Rythme visé par type d'objectif (kg/semaine). */
export const ADAPTIVE_GOAL_WEEKLY_RATE_KG: Record<NutritionGoal, number> = {
  lose: -0.5,
  maintain: 0,
  gain: 0.25,
}

/** Objectif atteint : on vise le maintien, plus la perte ou la prise. */
export function adaptiveGoalType(
  goal: Pick<WeightGoal, 'goal_type' | 'current_weight_kg' | 'target_weight_kg'>,
): NutritionGoal {
  return goal.goal_type !== 'maintain' && isWeightGoalReached(goal) ? 'maintain' : goal.goal_type
}

export type AdaptiveObservation = {
  avgIntake: number
  weeklyChangeKg: number
  maintenance: number
  low: number
  high: number
  confidence: TdeeConfidence
  windowDays: number
  loggedDays: number
  incompleteDays: number
  weighIns: number
}

export type AdaptiveCalorieTarget =
  | {
      status: 'insufficient'
      windowDays: number
      loggedDays: number
      requiredLoggedDays: number
      incompleteDays: number
      weighIns: number
      requiredWeighIns: number
      weighSpanDays: number
      requiredWeighSpanDays: number
    }
  | { status: 'implausible'; observation: AdaptiveObservation }
  | {
      status: 'aligned' | 'suggest'
      observation: AdaptiveObservation
      goalWeeklyRateKg: number
      /** Cible théorique pour le rythme visé, avant bornes. */
      idealCalories: number
      /** Cible proposée, bornée et au-dessus du plancher. */
      suggestedCalories: number
      currentCalories: number
      delta: number
      /** La proposition a été limitée par la borne hebdomadaire. */
      capped: boolean
      /** La proposition a été relevée au plancher calorique. */
      floored: boolean
      /** Plancher appliqué (selon le sexe, le plus prudent s'il est inconnu). */
      floorKcal: number
    }

export function adaptiveMaxStepKcal(currentCalories: number) {
  return Math.min(
    ADAPTIVE_MAX_STEP_KCAL,
    Math.round(currentCalories * ADAPTIVE_MAX_WEEKLY_CHANGE_RATIO),
  )
}

export function computeAdaptiveCalorieTarget(input: {
  meals: IntakeEntry[]
  weights: WeighInEntry[]
  currentCalories: number
  goalType: NutritionGoal
  /** Sexe pour le plancher calorique ; inconnu → plancher le plus prudent. */
  sex?: NutritionSex | null
  /** Poids actuel pour borner la perte à 1 % par semaine ; à défaut, dernière pesée. */
  currentWeightKg?: number | null
  now?: Date
}): AdaptiveCalorieTarget {
  const { meals, weights, currentCalories, goalType, now = new Date() } = input
  const estimate = estimateMaintenance(meals, weights, now, {
    windowDays: ADAPTIVE_WINDOW_DAYS,
    minLoggedDays: ADAPTIVE_MIN_LOGGED_DAYS,
    minWeighIns: ADAPTIVE_MIN_WEIGH_INS,
    minWeighSpanDays: ADAPTIVE_MIN_WEIGH_SPAN_DAYS,
  })

  if (estimate.status === 'insufficient') {
    return {
      status: 'insufficient',
      windowDays: estimate.windowDays,
      loggedDays: estimate.loggedDays,
      requiredLoggedDays: ADAPTIVE_MIN_LOGGED_DAYS,
      incompleteDays: estimate.incompleteDays,
      weighIns: estimate.weighIns,
      requiredWeighIns: ADAPTIVE_MIN_WEIGH_INS,
      weighSpanDays: estimate.weighSpanDays,
      requiredWeighSpanDays: ADAPTIVE_MIN_WEIGH_SPAN_DAYS,
    }
  }

  const observation: AdaptiveObservation = {
    avgIntake: estimate.avgIntake,
    weeklyChangeKg: estimate.weeklyChangeKg,
    maintenance: estimate.maintenance,
    low: estimate.low,
    high: estimate.high,
    confidence: estimate.confidence,
    windowDays: estimate.windowDays,
    loggedDays: estimate.loggedDays,
    incompleteDays: estimate.incompleteDays,
    weighIns: estimate.weighIns,
  }

  if (
    estimate.maintenance < ADAPTIVE_PLAUSIBLE_MAINTENANCE.min ||
    estimate.maintenance > ADAPTIVE_PLAUSIBLE_MAINTENANCE.max
  ) {
    return { status: 'implausible', observation }
  }

  const floorKcal = calorieFloorForSex(input.sex)
  const goalWeeklyRateKg = boundWeeklyRateKg(
    ADAPTIVE_GOAL_WEEKLY_RATE_KG[goalType],
    input.currentWeightKg ?? latestWeightKg(weights),
  )
  const idealCalories = Math.max(
    floorKcal,
    intakeForWeeklyChange(estimate.maintenance, goalWeeklyRateKg),
  )
  const maxStep = adaptiveMaxStepKcal(currentCalories)
  const rawDelta = idealCalories - currentCalories
  const boundedDelta = Math.max(-maxStep, Math.min(maxStep, rawDelta))
  const capped = boundedDelta !== rawDelta
  const bounded = Math.round((currentCalories + boundedDelta) / 10) * 10
  const suggestedCalories = Math.max(floorKcal, bounded)
  const floored = suggestedCalories !== bounded
  const delta = suggestedCalories - currentCalories

  return {
    status: Math.abs(delta) >= CALORIE_SUGGESTION_THRESHOLD ? 'suggest' : 'aligned',
    observation,
    goalWeeklyRateKg,
    idealCalories,
    suggestedCalories,
    currentCalories,
    delta,
    capped,
    floored,
    floorKcal,
  }
}

function latestWeightKg(weights: WeighInEntry[]) {
  let latest: WeighInEntry | null = null
  for (const entry of weights) {
    if (!latest || entry.logged_at > latest.logged_at) latest = entry
  }
  return latest ? Number(latest.weight_kg) : Number.NaN
}

// ---------------------------------------------------------------------------
// Décision de l'athlète (appareil) : une proposition par semaine au plus
// ---------------------------------------------------------------------------

export const ADAPTIVE_DECISION_KEY_PREFIX = 'adaptive-calorie-target:'

export type AdaptiveDecision = {
  decision: 'accepted' | 'dismissed'
  decidedAt: string
}

export function adaptiveDecisionKey(userId: string) {
  return `${ADAPTIVE_DECISION_KEY_PREFIX}${userId}`
}

export function readAdaptiveDecision(userId: string): AdaptiveDecision | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(adaptiveDecisionKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AdaptiveDecision>
    if (
      (parsed.decision === 'accepted' || parsed.decision === 'dismissed') &&
      typeof parsed.decidedAt === 'string'
    ) {
      return { decision: parsed.decision, decidedAt: parsed.decidedAt }
    }
  } catch {
    // Valeur illisible : on repart de zéro.
  }
  return null
}

export function writeAdaptiveDecision(
  userId: string,
  decision: AdaptiveDecision['decision'],
  now = new Date(),
) {
  if (typeof localStorage === 'undefined') return
  const value: AdaptiveDecision = { decision, decidedAt: now.toISOString() }
  localStorage.setItem(adaptiveDecisionKey(userId), JSON.stringify(value))
}

/** Date de la prochaine proposition possible, ou null si aucune pause en cours. */
export function adaptiveCooldownUntil(
  decision: AdaptiveDecision | null,
  now = new Date(),
): Date | null {
  if (!decision) return null
  const decidedAt = parseISO(decision.decidedAt)
  if (Number.isNaN(decidedAt.getTime())) return null
  if (differenceInCalendarDays(now, decidedAt) >= ADAPTIVE_COOLDOWN_DAYS) return null
  return addDaysToDate(decidedAt, ADAPTIVE_COOLDOWN_DAYS)
}

// ---------------------------------------------------------------------------
// Libellés
// ---------------------------------------------------------------------------

/** « −0,45 kg/sem », « +0,2 kg/sem », « stable ». */
export function formatWeeklyKg(value: number) {
  const rounded = Math.round(value * 100) / 100
  if (Math.abs(rounded) < 0.05) return 'stable'
  const sign = rounded > 0 ? '+' : '−'
  return `${sign}${Math.abs(rounded).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} kg/sem`
}

/**
 * Variation de poids prévue avec une cible : « ≈ −0,8 kg/sem » ou « ≈ stable ». Arrondie à
 * 100 g : l'estimation de la dépense ne permet pas d'être plus précis.
 */
export function expectedWeeklyChangeLabel(maintenance: number, dailyCalories: number) {
  const rounded = Math.round(weeklyChangeForIntake(maintenance, dailyCalories) * 10) / 10
  return `≈\u00a0${formatWeeklyKg(rounded).replace(' ', '\u00a0')}`
}

/** « maintien du poids » ou « −0,5 kg/sem ». */
export function goalRateLabel(rateKg: number) {
  return rateKg === 0 ? 'maintien du poids' : formatWeeklyKg(rateKg)
}
