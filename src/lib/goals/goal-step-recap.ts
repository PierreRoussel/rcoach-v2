import { differenceInCalendarDays } from 'date-fns'

import type { WeightEntry } from '@/lib/graphql/operations'
import { maxWeeklyLossKg } from '@/lib/nutrition/health-guards'

import type { GoalPath, GoalPathStep } from './goal-path'
import type { WeightGoal } from './weight-goal'

/**
 * Récap plein écran d'une étape franchie. Les étapes sont celles du chemin affiché sur
 * « Objectif poids » (`buildGoalPath`) : l'écran et la page ne peuvent pas se contredire.
 */

/** Sous une semaine, un rythme hebdomadaire n'a pas de sens. */
const MIN_PACE_DAYS = 7
/** Les premiers jours font surtout varier l'eau : pas d'alerte de rythme avant deux semaines. */
const MIN_FAST_LOSS_DAYS = 14

export type GoalStepRecap = {
  step: GoalPathStep
  /** Rang de l'étape, à partir de 1. */
  position: number
  total: number
  from: Date
  to: Date
  days: number
  /** Variation absolue depuis l'étape précédente (ou le départ). */
  changeKg: number
  weeklyPaceKg: number | null
  isLossTooFast: boolean
  weighIns: number
  path: GoalPath
}

export type GoalStepProgress = { goalKey: string; reached: number }

export function goalStepKey(
  goal: Pick<WeightGoal, 'created_at' | 'start_weight_kg' | 'target_weight_kg'>,
) {
  return `${goal.created_at}:${goal.start_weight_kg}:${goal.target_weight_kg}`
}

export type GoalStepCheck =
  /** Rien de neuf. */
  | { action: 'none' }
  /** À mémoriser sans rien afficher : nouvel objectif, premier passage ou cible atteinte. */
  | { action: 'store'; reached: number }
  | { action: 'announce'; reached: number; previouslyReached: number }

/** Seul un nouveau record d'étapes s'annonce : une oscillation autour d'une étape ne la refête pas. */
export function checkGoalSteps(
  path: GoalPath,
  goalKey: string,
  stored: GoalStepProgress | null,
): GoalStepCheck {
  const reached = path.steps.filter((step) => step.reached).length
  if (!stored || stored.goalKey !== goalKey) {
    return { action: 'store', reached }
  }
  if (reached <= stored.reached) {
    return { action: 'none' }
  }
  // La cible a son propre écran (`WeightGoalReachedCelebrationOverlay`).
  return path.isReached
    ? { action: 'store', reached }
    : { action: 'announce', reached, previouslyReached: stored.reached }
}

export function buildGoalStepRecap(
  path: GoalPath,
  entries: readonly WeightEntry[],
  reached: number,
  previouslyReached: number,
): GoalStepRecap | null {
  const step = path.steps[reached - 1]
  if (!step) {
    return null
  }

  const origin = previouslyReached > 0 ? path.steps[previouslyReached - 1]! : path.past[0]!
  const from = new Date(origin.time)
  const to = new Date(path.current.time)
  const days = Math.max(1, differenceInCalendarDays(to, from))
  const changeKg = Math.round(Math.abs(path.current.weight - origin.weight) * 10) / 10
  const weeklyPaceKg = days >= MIN_PACE_DAYS ? (changeKg / days) * 7 : null

  return {
    step,
    position: reached,
    total: path.steps.length,
    from,
    to,
    days,
    changeKg,
    weeklyPaceKg,
    isLossTooFast:
      path.goalType === 'lose' &&
      days >= MIN_FAST_LOSS_DAYS &&
      weeklyPaceKg != null &&
      weeklyPaceKg > maxWeeklyLossKg(path.current.weight),
    weighIns: entries.filter((entry) => {
      const time = Date.parse(entry.logged_at)
      return time >= origin.time && time <= path.current.time
    }).length,
    path,
  }
}

// ---------------------------------------------------------------------------
// Étapes déjà fêtées (appareil), effacées à la déconnexion (`sign-out.ts`)
// ---------------------------------------------------------------------------

export function goalStepProgressKey(userId: string) {
  return `weight-goal-step:${userId}`
}

export function readGoalStepProgress(userId: string): GoalStepProgress | null {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(goalStepProgressKey(userId)) ?? 'null',
    ) as Partial<GoalStepProgress> | null
    if (typeof parsed?.goalKey === 'string' && typeof parsed.reached === 'number') {
      return { goalKey: parsed.goalKey, reached: parsed.reached }
    }
  } catch {
    // Valeur illisible ou stockage indisponible : on repart de l'état actuel, sans annonce.
  }
  return null
}

export function writeGoalStepProgress(userId: string, progress: GoalStepProgress) {
  try {
    localStorage.setItem(goalStepProgressKey(userId), JSON.stringify(progress))
  } catch {
    // Stockage plein ou indisponible : l'étape ne sera pas annoncée, sans bloquer l'écran.
  }
}
