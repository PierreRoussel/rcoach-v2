import { format, isToday, isYesterday } from 'date-fns'
import { fr } from 'date-fns/locale'

import type { ActiveExerciseDraft } from '@/lib/db/dexie'
import type { Exercise, WorkoutSummary } from '@/lib/graphql/operations'
import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import type { CircuitExercise } from '@/lib/workout/workout-circuit'
import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'

type WorkoutSet = WorkoutSummary['workout_exercises'][number]['sets'][number]
type WorkoutExercise = WorkoutSummary['workout_exercises'][number]

type DraftExerciseInput = (Pick<
  ActiveExerciseDraft,
  'exerciseId' | 'exerciseName' | 'sets'
> | CircuitExercise) & { equipment?: string | null; trackingMode?: string | null }

type CatalogExercise = Pick<Exercise, 'id' | 'name' | 'is_public' | 'forked_from_id'>

/** Règle figée du décompte des badges : ne pas l'aligner sur `exercise-metric`. */
function isWorkingSet(set: WorkoutSet) {
  return set.set_type !== 'warmup' && set.reps != null && set.reps > 0
}

function scoreSet(weightKg: number | null, reps: number | null) {
  return (weightKg ?? 0) * (reps ?? 0)
}

function getExerciseKey(entry: WorkoutExercise) {
  const exerciseId = entry.exercise?.id ?? entry.id
  const equipment = entry.equipment ?? entry.exercise?.equipment ?? null
  return exerciseInstanceKey(exerciseId, equipment)
}

export function computeDraftVolume(exercises: DraftExerciseInput[]): number {
  let volume = 0

  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      const weight = set.weightKg ?? null
      const reps = set.reps ?? null
      if (weight != null && reps != null) {
        volume += weight * reps
      }
    }
  }

  return volume
}

export function draftToWorkoutSummary(
  draft: {
    title: string
    startedAt: string
    exercises: DraftExerciseInput[]
  },
  endedAt: string,
  /** Catalogue : reconnaît la copie modifiée d'un exercice public. */
  catalog: readonly CatalogExercise[] = [],
): WorkoutSummary {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]))
  const origin = (exerciseId: string) => {
    const exercise = byId.get(exerciseId)
    const source = exercise?.forked_from_id ? byId.get(exercise.forked_from_id) : undefined
    return {
      is_public: exercise?.is_public,
      forked_from: source ? { name: source.name, is_public: source.is_public } : null,
    }
  }

  return {
    id: '__draft__',
    title: draft.title,
    started_at: draft.startedAt,
    ended_at: endedAt,
    workout_exercises: draft.exercises.map((exercise, index) => ({
      id: `draft-exercise-${index}`,
      // Équipement de la ligne conservé : sinon clé `id|other` → faux records.
      equipment: exercise.equipment ?? null,
      tracking_mode: exercise.trackingMode ?? null,
      exercise: {
        id: exercise.exerciseId,
        name: exercise.exerciseName,
        name_fr:
          'exerciseNameFr' in exercise ? exercise.exerciseNameFr ?? null : null,
        muscle_group: null,
        equipment: null,
        ...origin(exercise.exerciseId),
      },
      sets: exercise.sets.map((set, setIndex) => ({
        set_index: setIndex,
        weight_kg: set.weightKg ?? null,
        reps: set.reps ?? null,
        set_type: set.setType ?? 'normal',
        rpe: set.rpe ?? null,
        duration_seconds: set.durationSeconds ?? null,
        distance_km: set.distanceKm ?? null,
      })),
    })),
  }
}

export function computeWorkoutVolume(workout: WorkoutSummary): number {
  let volume = 0

  for (const entry of workout.workout_exercises) {
    for (const set of entry.sets) {
      if (set.weight_kg != null && set.reps != null) {
        volume += set.weight_kg * set.reps
      }
    }
  }

  return volume
}

export function formatWorkoutDuration(
  startedAt: string,
  endedAt: string | null,
): string | null {
  if (endedAt == null) {
    return null
  }

  const minutes = Math.round(
    (new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000,
  )

  if (minutes < 1) {
    return '<1min'
  }

  if (minutes < 60) {
    return `${minutes}min`
  }

  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60

  return remainder > 0 ? `${hours}h${String(remainder).padStart(2, '0')}` : `${hours}h`
}

export function formatWorkoutDateTime(date: string | Date): string {
  const value = typeof date === 'string' ? new Date(date) : date
  const time = format(value, 'HH:mm', { locale: fr })

  if (isToday(value)) {
    return `Aujourd'hui à ${time}`
  }

  if (isYesterday(value)) {
    return `Hier à ${time}`
  }

  return format(value, "d MMMM 'à' HH:mm", { locale: fr })
}

export function formatWorkoutVolume(kg: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(kg))} kg`
}

const DEFAULT_BODY_WEIGHT_KG = 70
/** Rest between sets lowers average burn vs continuous cardio MET tables. */
const STRENGTH_ACTIVE_TIME_FRACTION = 0.72
/** Typical share of session energy from fat during mixed strength work. */
const WORKOUT_FAT_OXIDATION_FRACTION = 0.35
const KCAL_PER_GRAM_FAT = 9

export function getWorkoutDurationMinutes(startedAt: string, endedAt: string): number {
  const minutes = Math.round(
    (new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000,
  )

  return Math.max(1, minutes)
}

function resolveStrengthTrainingMet(
  durationMinutes: number,
  volumeKg: number,
  completedSets: number,
  avgHeartRateBpm?: number | null,
): number {
  const volumePerMinute = volumeKg / durationMinutes
  let met = 3.5

  if (volumePerMinute >= 80 || completedSets >= 20) {
    met = 5
  } else if (volumePerMinute >= 40 || completedSets >= 12) {
    met = 4.5
  } else if (volumePerMinute >= 15 || completedSets >= 8) {
    met = 4
  }

  if (avgHeartRateBpm != null && avgHeartRateBpm >= 100) {
    const heartRateBoost = Math.min(0.8, Math.max(0, (avgHeartRateBpm - 100) / 80))
    met += heartRateBoost
  }

  return met
}

export function estimateWorkoutCalories(input: {
  startedAt: string
  endedAt: string
  volumeKg: number
  completedSets: number
  bodyWeightKg?: number | null
  avgHeartRateBpm?: number | null
}): number {
  const durationMinutes = getWorkoutDurationMinutes(input.startedAt, input.endedAt)
  const effectiveDurationHours = (durationMinutes / 60) * STRENGTH_ACTIVE_TIME_FRACTION
  const bodyWeightKg =
    input.bodyWeightKg != null && input.bodyWeightKg > 0
      ? input.bodyWeightKg
      : DEFAULT_BODY_WEIGHT_KG
  const met = resolveStrengthTrainingMet(
    durationMinutes,
    input.volumeKg,
    input.completedSets,
    input.avgHeartRateBpm,
  )

  return Math.round(Math.max(1, met * bodyWeightKg * effectiveDurationHours))
}

export function formatWorkoutCalories(kcal: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(kcal)} kcal`
}

/** Estimated fat oxidized during the session (not full caloric deficit). */
export function estimateFatGramsFromCalories(kcal: number): number {
  if (kcal <= 0) {
    return 0
  }

  const grams = (kcal * WORKOUT_FAT_OXIDATION_FRACTION) / KCAL_PER_GRAM_FAT
  return Math.round(grams * 10) / 10
}

export function formatWorkoutFatEquivalent(kcal: number): string {
  const grams = estimateFatGramsFromCalories(kcal)
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: grams >= 10 ? 0 : 1,
  }).format(grams)

  return `${formatted} g`
}

type ExerciseBest = {
  volume: number
  oneRm: number
}

function isPersonalRecord(
  set: WorkoutSet,
  previousBest: ExerciseBest | undefined,
): boolean {
  if (!isWorkingSet(set) || set.weight_kg == null || set.reps == null) {
    return false
  }

  const volume = scoreSet(set.weight_kg, set.reps)
  const oneRm = estimateOneRepMax(set.weight_kg, set.reps)
  const best = previousBest ?? { volume: 0, oneRm: 0 }

  return volume > best.volume || oneRm > best.oneRm
}

function applySetToBest(set: WorkoutSet, previousBest: ExerciseBest | undefined): ExerciseBest {
  if (!isWorkingSet(set) || set.weight_kg == null || set.reps == null) {
    return previousBest ?? { volume: 0, oneRm: 0 }
  }

  const volume = scoreSet(set.weight_kg, set.reps)
  const oneRm = estimateOneRepMax(set.weight_kg, set.reps)
  const best = previousBest ?? { volume: 0, oneRm: 0 }

  return {
    volume: Math.max(best.volume, volume),
    oneRm: Math.max(best.oneRm, oneRm),
  }
}

function accumulateWorkoutBests(
  workout: WorkoutSummary,
  bests: Map<string, ExerciseBest>,
) {
  for (const entry of workout.workout_exercises) {
    const key = getExerciseKey(entry)

    for (const set of entry.sets) {
      const current = bests.get(key)
      bests.set(key, applySetToBest(set, current))
    }
  }
}

/**
 * Séries record en charge, pour les **badges seulement** : ce calcul est figé, sinon d'anciennes
 * séances débloqueraient des badges en masse. Affichage : `personal-records.ts`.
 */
export function countWorkoutPersonalRecords(
  targetWorkout: WorkoutSummary,
  allWorkouts: WorkoutSummary[],
): number {
  const targetTime = new Date(targetWorkout.started_at).getTime()
  const historicalBests = new Map<string, ExerciseBest>()

  for (const workout of allWorkouts) {
    if (workout.id === targetWorkout.id) {
      continue
    }

    if (new Date(workout.started_at).getTime() >= targetTime) {
      continue
    }

    accumulateWorkoutBests(workout, historicalBests)
  }

  const runningBests = new Map(historicalBests)
  let prCount = 0

  for (const entry of targetWorkout.workout_exercises) {
    const key = getExerciseKey(entry)

    for (const set of entry.sets) {
      const previousBest = runningBests.get(key)

      if (isPersonalRecord(set, previousBest)) {
        prCount += 1
      }

      runningBests.set(key, applySetToBest(set, previousBest))
    }
  }

  return prCount
}

export function getProfileInitials(displayName: string): string {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
