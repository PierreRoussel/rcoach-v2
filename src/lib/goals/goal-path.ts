import { format, isBefore, parseISO, startOfDay, startOfWeek } from 'date-fns'

import type { WeightEntry } from '@/lib/graphql/operations'

import {
  clampWeightKg,
  formatWeightKg,
  goalProgressPercent,
  isWeightGoalReached,
  progressKgSinceStart,
  type GoalChartProjection,
  type WeightGoal,
} from './weight-goal'

const WEEK_OPTS = { weekStartsOn: 1 as const }
const DAY_MS = 86_400_000
/** Étapes intermédiaires au plus : au-delà, la rangée ne tient plus sur un téléphone. */
const MAX_INTERMEDIATE_STEPS = 4
const STEP_SIZES_KG = [0.5, 1, 2, 2.5, 4, 5, 10, 20, 50]
/** Une étape collée au départ ou à la cible (en part de l'écart entre étapes) n'apporte rien. */
const MIN_EDGE_RATIO = 0.3

export type GoalPathPoint = { time: number; weight: number }

export type GoalPathStep = GoalPathPoint & {
  reached: boolean
  isTarget: boolean
}

export type GoalPath = {
  goalType: 'lose' | 'gain'
  /** Départ, moyennes hebdomadaires depuis le départ, puis poids actuel (dernier point). */
  past: GoalPathPoint[]
  current: GoalPathPoint
  target: GoalPathPoint
  /** Étapes ordonnées du départ vers la cible ; la dernière est la cible. */
  steps: GoalPathStep[]
  nextStep: GoalPathStep | null
  isReached: boolean
}

/** Poids ronds entre le départ et la cible, cible comprise. */
export function buildGoalStepWeights(startKg: number, targetKg: number): number[] {
  const low = Math.min(startKg, targetKg)
  const high = Math.max(startKg, targetKg)

  for (const size of STEP_SIZES_KG) {
    const margin = size * MIN_EDGE_RATIO
    const weights: number[] = []
    for (let index = Math.ceil(low / size); index * size <= high; index += 1) {
      const weight = index * size
      if (weight - low >= margin && high - weight >= margin) {
        weights.push(weight)
      }
    }
    if (weights.length <= MAX_INTERMEDIATE_STEPS) {
      return [...(targetKg < startKg ? weights.reverse() : weights), targetKg]
    }
  }

  return [targetKg]
}

function buildPastPoints(goal: WeightGoal, entries: readonly WeightEntry[], now: Date) {
  const createdAt = parseISO(goal.created_at)
  const start = isBefore(createdAt, now) ? createdAt : now
  const startDay = startOfDay(start)
  const currentWeek = startOfWeek(now, WEEK_OPTS)
  const weeks = new Map<string, GoalPathPoint[]>()

  for (const entry of entries) {
    const loggedAt = parseISO(entry.logged_at)
    if (loggedAt < startDay || loggedAt >= currentWeek) {
      continue
    }
    const key = format(startOfWeek(loggedAt, WEEK_OPTS), 'yyyy-MM-dd')
    const points = weeks.get(key) ?? []
    points.push({ time: loggedAt.getTime(), weight: Number(entry.weight_kg) })
    weeks.set(key, points)
  }

  const averages = [...weeks.values()]
    .map((points) => ({
      time: points.reduce((sum, point) => sum + point.time, 0) / points.length,
      weight: clampWeightKg(points.reduce((sum, point) => sum + point.weight, 0) / points.length),
    }))
    .filter((point) => point.time - start.getTime() >= DAY_MS)
    .sort((a, b) => a.time - b.time)

  const current = { time: now.getTime(), weight: clampWeightKg(goal.current_weight_kg) }
  if (now.getTime() - start.getTime() < DAY_MS) {
    return [current]
  }

  return [
    { time: start.getTime(), weight: clampWeightKg(goal.start_weight_kg) },
    ...averages,
    current,
  ]
}

/** Dernier passage de la courbe réelle par ce poids. */
function findCrossingTime(past: readonly GoalPathPoint[], weight: number) {
  for (let index = past.length - 1; index > 0; index -= 1) {
    const from = past[index - 1]!
    const to = past[index]!
    if ((from.weight - weight) * (to.weight - weight) <= 0 && from.weight !== to.weight) {
      const ratio = (weight - from.weight) / (to.weight - from.weight)
      return from.time + ratio * (to.time - from.time)
    }
  }
  return past[past.length - 1]!.time
}

/** Chemin complet départ → aujourd'hui → cible. `null` pour une conservation. */
export function buildGoalPath(
  goal: WeightGoal,
  entries: readonly WeightEntry[],
  projection: GoalChartProjection | null,
  now: Date = new Date(),
): GoalPath | null {
  if (goal.goal_type === 'maintain') {
    return null
  }

  const goalType = goal.goal_type
  const isReached = isWeightGoalReached(goal)
  const past = buildPastPoints(goal, entries, now)
  const current = past[past.length - 1]!
  const targetWeight = clampWeightKg(goal.target_weight_kg)
  const remaining = Math.abs(current.weight - targetWeight)

  let targetTime = findCrossingTime(past, targetWeight)
  if (!isReached) {
    const projectedTime = projection?.projectedDate.getTime() ?? 0
    // Date visée déjà passée (pas de pesée récente) : on repart d'aujourd'hui au même rythme.
    const weeklyRate = projection?.weeklyRateKg || (goalType === 'lose' ? 0.5 : 0.25)
    targetTime =
      projectedTime > current.time
        ? projectedTime
        : current.time + Math.max(1, remaining / weeklyRate) * 7 * DAY_MS
  }

  const steps = buildGoalStepWeights(clampWeightKg(goal.start_weight_kg), targetWeight).map(
    (weight): GoalPathStep => {
      const reached = goalType === 'lose' ? current.weight <= weight : current.weight >= weight
      const isTarget = weight === targetWeight
      const time = isTarget
        ? targetTime
        : reached
          ? findCrossingTime(past, weight)
          : current.time +
            (Math.abs(current.weight - weight) / remaining) * (targetTime - current.time)
      return { weight, time, reached, isTarget }
    },
  )

  return {
    goalType,
    past,
    current,
    target: { time: targetTime, weight: targetWeight },
    steps,
    nextStep: steps.find((step) => !step.reached) ?? null,
    isReached,
  }
}

/** Étapes franchies au poids actuel, sans construire toute la courbe. */
export function countReachedGoalSteps(
  goal: Pick<WeightGoal, 'goal_type' | 'start_weight_kg' | 'target_weight_kg' | 'current_weight_kg'>,
): number {
  if (goal.goal_type === 'maintain') {
    return 0
  }
  const current = clampWeightKg(goal.current_weight_kg)
  return buildGoalStepWeights(
    clampWeightKg(goal.start_weight_kg),
    clampWeightKg(goal.target_weight_kg),
  ).filter((weight) => (goal.goal_type === 'lose' ? current <= weight : current >= weight)).length
}

/** Titre et encouragement, sans promesse de date (la date reste une estimation Premium). */
export function getGoalPathCopy(
  path: GoalPath,
  goal: WeightGoal,
): { headline: string; encouragement: string } {
  const { nextStep } = path
  if (!nextStep) {
    return {
      headline: 'Objectif atteint, bravo !',
      encouragement: 'Toutes les étapes sont franchies.',
    }
  }

  const headline = `Plus que ${formatWeightKg(
    Math.abs(path.current.weight - nextStep.weight),
  )} avant ${nextStep.isTarget ? 'votre objectif' : formatWeightKg(nextStep.weight)}`

  const progress = Math.round(progressKgSinceStart(goal) * 10) / 10
  if (progress < 0) {
    return {
      headline,
      encouragement: 'Le poids varie d’un jour à l’autre. Seule la tendance compte.',
    }
  }
  if (progress === 0) {
    return {
      headline,
      encouragement: 'Votre chemin est tracé. Avancez une étape à la fois.',
    }
  }

  const total = formatWeightKg(Math.abs(goal.start_weight_kg - goal.target_weight_kg))
  const done = `${formatWeightKg(progress)} sur ${total}`
  return {
    headline,
    encouragement:
      goalProgressPercent(goal) >= 50
        ? `Plus de la moitié du chemin est derrière vous : ${done}.`
        : `Déjà ${done}. Chaque étape compte.`,
  }
}

export function summarizeGoalPath(path: GoalPath): string {
  const reached = path.steps.filter((step) => step.reached).length
  const start = path.past[0]!
  return (
    `Chemin vers ${formatWeightKg(path.target.weight)} : départ à ${formatWeightKg(start.weight)}, ` +
    `${formatWeightKg(path.current.weight)} aujourd’hui, ` +
    `${reached} étape${reached > 1 ? 's' : ''} sur ${path.steps.length} franchie${reached > 1 ? 's' : ''}.`
  )
}
