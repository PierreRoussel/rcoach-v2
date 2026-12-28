import { differenceInCalendarDays, parseISO, subDays } from 'date-fns'

import { dailyWeight, type IntakeEntry, type WeighInEntry } from '@/lib/nutrition/adaptive-tdee'
import { toDateKey } from '@/lib/nutrition/dates'
import type { NutritionSex } from '@/lib/nutrition/types'

import {
  ADAPTIVE_MIN_WEIGH_INS,
  ADAPTIVE_MIN_WEIGH_SPAN_DAYS,
  ADAPTIVE_WINDOW_DAYS,
  adaptiveCooldownUntil,
  adaptiveGoalType,
  computeAdaptiveCalorieTarget,
  type AdaptiveCalorieTarget,
  type AdaptiveDecision,
} from './adaptive-calorie-target'
import type { WeightGoal } from './weight-goal'

/**
 * Annonce plein écran « Votre métabolisme est estimé » : quand le journal et les
 * pesées suffisent, l'app annonce la dépense observée au lieu d'attendre que
 * l'athlète ouvre la carte « Ajuster mon objectif ». Même calcul que la carte
 * (`computeAdaptiveCalorieTarget`) : les deux ne peuvent pas se contredire.
 */

/** La dernière pesée doit être récente : on n'annonce pas un métabolisme « actuel » sur de vieilles données. */
export const METABOLISM_MAX_WEIGH_IN_AGE_DAYS = 7
/** Délai minimal entre deux annonces. */
export const METABOLISM_REPEAT_DAYS = 14
/** Sous cet écart avec la dernière annonce, et sans proposition, il n'y a rien de neuf à dire. */
export const METABOLISM_MIN_CHANGE_KCAL = 100

export type MetabolismInsight = Extract<AdaptiveCalorieTarget, { status: 'aligned' | 'suggest' }> & {
  /** Sans objectif de poids, l'estimation est annoncée sans proposer de cible. */
  hasGoal: boolean
  /** Dépense annoncée la fois précédente, pour montrer l'évolution. */
  previousMaintenance: number | null
}

export type MetabolismAnnouncement = {
  announcedAt: string
  maintenance: number
}

function latestLoggedAt(weights: WeighInEntry[]): Date | null {
  let latest: Date | null = null
  for (const entry of weights) {
    const date = parseISO(entry.logged_at)
    if (Number.isNaN(date.getTime())) continue
    if (!latest || date > latest) latest = date
  }
  return latest
}

/**
 * Premier filtre, sans le journal des repas : évite de charger trois semaines de
 * diète à chaque ouverture quand aucune annonce n'est possible.
 */
export function isMetabolismCheckDue(input: {
  weights: WeighInEntry[]
  announcement: MetabolismAnnouncement | null
  decision: AdaptiveDecision | null
  now?: Date
}): boolean {
  const { weights, announcement, decision, now = new Date() } = input
  if (adaptiveCooldownUntil(decision, now)) return false

  const latest = latestLoggedAt(weights)
  if (!latest || differenceInCalendarDays(now, latest) > METABOLISM_MAX_WEIGH_IN_AGE_DAYS) return false

  if (announcement) {
    const announcedAt = parseISO(announcement.announcedAt)
    if (differenceInCalendarDays(now, announcedAt) < METABOLISM_REPEAT_DAYS) return false
    if (latest <= announcedAt) return false
  }

  const from = toDateKey(subDays(now, ADAPTIVE_WINDOW_DAYS - 1))
  const to = toDateKey(now)
  const days = [...dailyWeight(weights).keys()].filter((key) => key >= from && key <= to).sort()
  return (
    days.length >= ADAPTIVE_MIN_WEIGH_INS &&
    differenceInCalendarDays(parseISO(days.at(-1)!), parseISO(days[0])) >= ADAPTIVE_MIN_WEIGH_SPAN_DAYS
  )
}

/** Annonce à afficher, ou null (données insuffisantes, estimation peu fiable, rien de neuf). */
export function resolveMetabolismInsight(input: {
  meals: IntakeEntry[]
  weights: WeighInEntry[]
  currentCalories: number
  goal: Pick<WeightGoal, 'goal_type' | 'current_weight_kg' | 'target_weight_kg'> | null
  sex?: NutritionSex | null
  announcement: MetabolismAnnouncement | null
  decision: AdaptiveDecision | null
  now?: Date
}): MetabolismInsight | null {
  const { goal, announcement, now = new Date() } = input
  if (!isMetabolismCheckDue({ ...input, now })) return null

  const result = computeAdaptiveCalorieTarget({
    meals: input.meals,
    weights: input.weights,
    currentCalories: input.currentCalories,
    goalType: goal ? adaptiveGoalType(goal) : 'maintain',
    sex: input.sex,
    currentWeightKg: goal?.current_weight_kg,
    now,
  })
  if (result.status !== 'aligned' && result.status !== 'suggest') return null
  if (result.observation.confidence === 'low') return null

  const hasProposal = goal != null && result.status === 'suggest'
  if (
    announcement &&
    !hasProposal &&
    Math.abs(result.observation.maintenance - announcement.maintenance) < METABOLISM_MIN_CHANGE_KCAL
  ) {
    return null
  }

  return { ...result, hasGoal: goal != null, previousMaintenance: announcement?.maintenance ?? null }
}

// ---------------------------------------------------------------------------
// Dernière annonce (appareil), effacée à la déconnexion (`sign-out.ts`)
// ---------------------------------------------------------------------------

export const METABOLISM_ANNOUNCEMENT_KEY_PREFIX = 'metabolism-announcement:'

export function metabolismAnnouncementKey(userId: string) {
  return `${METABOLISM_ANNOUNCEMENT_KEY_PREFIX}${userId}`
}

export function readMetabolismAnnouncement(userId: string): MetabolismAnnouncement | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(metabolismAnnouncementKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MetabolismAnnouncement>
    if (
      typeof parsed.announcedAt === 'string' &&
      !Number.isNaN(parseISO(parsed.announcedAt).getTime()) &&
      typeof parsed.maintenance === 'number'
    ) {
      return { announcedAt: parsed.announcedAt, maintenance: parsed.maintenance }
    }
  } catch {
    // Valeur illisible : on repart de zéro.
  }
  return null
}

export function writeMetabolismAnnouncement(userId: string, maintenance: number, now = new Date()) {
  if (typeof localStorage === 'undefined') return
  const value: MetabolismAnnouncement = { announcedAt: now.toISOString(), maintenance }
  try {
    localStorage.setItem(metabolismAnnouncementKey(userId), JSON.stringify(value))
  } catch {
    // Stockage plein ou indisponible : l'annonce pourra revenir, sans bloquer l'écran.
  }
}
