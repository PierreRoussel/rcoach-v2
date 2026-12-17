import { MUSCLE_GROUP_LABELS } from '@/lib/stats/muscle-groups'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'

/**
 * Pondération des muscles travaillés par un exercice — **seul endroit à modifier**.
 *
 * Le muscle principal compte pour `primary`, chaque muscle secondaire pour `secondary`.
 * Les calculs ramènent le principal à 1 : une série d'un exercice compte pour 1 série
 * sur le muscle principal et `secondary / primary` série sur chaque secondaire.
 */
export const MUSCLE_ROLE_WEIGHTS = {
  primary: 2,
  secondary: 1,
} as const

export type MuscleRole = keyof typeof MUSCLE_ROLE_WEIGHTS

export type ExerciseMuscleInput = {
  muscleGroup?: string | null
  secondaryMuscleGroups?: readonly string[] | null
}

export type WeightedMuscle = {
  muscle: MuscleGroup
  role: MuscleRole
  /** Part relative au muscle principal (principal = 1). */
  weight: number
}

function toKnownMuscleGroup(value: string | null | undefined): MuscleGroup | null {
  if (!value) {
    return null
  }
  const normalized = value.trim().toLowerCase()
  return normalized in MUSCLE_GROUP_LABELS ? (normalized as MuscleGroup) : null
}

/** Muscles secondaires valides, dédoublonnés, sans le principal ni « corps entier » / « cardio ». */
export function normalizeSecondaryMuscleGroups(
  primary: string | null | undefined,
  secondary: readonly string[] | null | undefined,
): MuscleGroup[] {
  const main = toKnownMuscleGroup(primary) ?? 'full_body'
  const result: MuscleGroup[] = []
  for (const value of secondary ?? []) {
    const group = toKnownMuscleGroup(value)
    if (!group || group === main || group === 'full_body' || group === 'cardio') {
      continue
    }
    if (!result.includes(group)) {
      result.push(group)
    }
  }
  return result
}

/** Muscles travaillés par un exercice avec leur poids (principal en premier). */
export function getWeightedMuscles(input: ExerciseMuscleInput): WeightedMuscle[] {
  const primary = toKnownMuscleGroup(input.muscleGroup) ?? 'full_body'
  const ratio = MUSCLE_ROLE_WEIGHTS.secondary / MUSCLE_ROLE_WEIGHTS.primary

  return [
    { muscle: primary, role: 'primary', weight: 1 },
    ...normalizeSecondaryMuscleGroups(primary, input.secondaryMuscleGroups).map(
      (muscle): WeightedMuscle => ({ muscle, role: 'secondary', weight: ratio }),
    ),
  ]
}

/** Lecture tolérante d'une ligne GraphQL `exercise { muscle_group secondary_muscle_groups }`. */
export function readExerciseMuscles(
  exercise:
    | { muscle_group?: string | null; secondary_muscle_groups?: readonly string[] | null }
    | null
    | undefined,
): ExerciseMuscleInput {
  return {
    muscleGroup: exercise?.muscle_group ?? null,
    secondaryMuscleGroups: exercise?.secondary_muscle_groups ?? [],
  }
}

/** Arrondi d'affichage des séries pondérées (ex. 7,5). */
export function roundWeightedSets(value: number): number {
  return Math.round(value * 10) / 10
}
