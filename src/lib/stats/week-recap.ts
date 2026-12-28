/**
 * Récap de la semaine de l'athlète (SPEC-ATH-025), fonctions pures.
 * Réutilise les totaux de `weekly-stats` et les records de `personal-records`.
 */
import type { WorkoutSummary } from '@/lib/graphql/operations'
import { computeMuscleVolumeStats } from '@/lib/stats/analytics'
import {
  detectWorkoutPersonalRecords,
  personalRecordInstanceKey,
  type PersonalRecordHit,
} from '@/lib/stats/personal-records'
import type { RecapWeek } from '@/lib/stats/recap-week'
import { computeTrainingTotals, type TrainingTotals } from '@/lib/stats/weekly-stats'
import { toDateKey } from '@/lib/nutrition/dates'
import { ambiguousExerciseIds } from '@/lib/workout/exercise-labels'
import { formatRecordDelta } from '@/lib/workout/recap-metrics'
import { MAX_WORKOUT_DURATION_MS } from '@/lib/workout/workout-end-time'

export type WeekTraining = {
  sessions: number
  /** Séances par jour, du lundi au dimanche. */
  perDay: number[]
  totals: TrainingTotals
  /** null si aucune séance n'a de durée exploitable. */
  durationMinutes: number | null
  topMuscles: string[]
  /** null : semaine en cours, semaine précédente vide ou écart trop grand pour être parlant. */
  volumeChangePct: number | null
}

function inRange(workout: WorkoutSummary, start: Date, end: Date) {
  const time = Date.parse(workout.started_at)
  return time >= start.getTime() && time < end.getTime()
}

/** Séances terminées, commencées dans la semaine. */
export function weekWorkouts(workouts: readonly WorkoutSummary[], week: RecapWeek) {
  return workouts.filter((workout) => workout.ended_at && inRange(workout, week.start, week.end))
}

/** Séance ajoutée à la main depuis le calendrier : enregistrée avec 1 min, ce n'est pas une durée. */
const PLACEHOLDER_DURATION_MS = 60_000

function durationMs(workout: WorkoutSummary) {
  const duration = Date.parse(workout.ended_at ?? '') - Date.parse(workout.started_at)
  return duration > PLACEHOLDER_DURATION_MS && duration <= MAX_WORKOUT_DURATION_MS ? duration : 0
}

/** `workouts` : séances terminées de la semaine et de la précédente. */
export function buildWeekTraining(workouts: readonly WorkoutSummary[], week: RecapWeek): WeekTraining {
  const own = weekWorkouts(workouts, week)
  const before = workouts.filter(
    (workout) => workout.ended_at && inRange(workout, week.previousStart, week.start),
  )
  const totals = computeTrainingTotals(own)
  const previousVolume = computeTrainingTotals(before).volume
  const change =
    week.isCurrent || previousVolume <= 0 || totals.volume <= 0
      ? null
      : Math.round(((totals.volume - previousVolume) / previousVolume) * 100)
  const minutes = Math.round(own.reduce((sum, workout) => sum + durationMs(workout), 0) / 60_000)
  return {
    sessions: own.length,
    perDay: week.dayKeys.map(
      (day) => own.filter((workout) => toDateKey(new Date(workout.started_at)) === day).length,
    ),
    totals,
    durationMinutes: minutes > 0 ? minutes : null,
    topMuscles: computeMuscleVolumeStats(own)
      .filter((muscle) => muscle.sets > 0)
      .sort((left, right) => right.sets - left.sets)
      .slice(0, 3)
      .map((muscle) => muscle.label),
    volumeChangePct: change != null && Math.abs(change) <= 200 ? change : null,
  }
}

/**
 * Records de la semaine face à TOUT l'historique d'avant le lundi : la semaine est traitée comme
 * une seule séance, donc un exercice battu deux fois ne compte qu'une fois.
 * Exclus : une première fois, et un simple record de volume (charge × reps).
 */
export function buildWeekRecords(
  workouts: readonly WorkoutSummary[],
  history: readonly WorkoutSummary[],
  week: RecapWeek,
): PersonalRecordHit[] {
  const own = weekWorkouts(workouts, week).sort(
    (left, right) => Date.parse(left.started_at) - Date.parse(right.started_at),
  )
  if (own.length === 0) return []
  const merged: WorkoutSummary = {
    ...own[0]!,
    id: `week-${week.startKey}`,
    started_at: week.start.toISOString(),
    workout_exercises: own.flatMap((workout) => workout.workout_exercises),
  }
  return detectWorkoutPersonalRecords(merged, history)
    .filter((hit) => hit.previousBest != null && hit.kinds.some((kind) => kind !== 'volume'))
}

/** Exercices faits avec plusieurs équipements dans la semaine : l'équipement est alors affiché. */
export function weekAmbiguousExerciseIds(workouts: readonly WorkoutSummary[]): Set<string> {
  const instances = new Map<string, { exerciseId: string }>()
  for (const { exercise, equipment } of workouts.flatMap((workout) => workout.workout_exercises)) {
    if (!exercise) continue
    const instance = { exerciseId: exercise.id, equipment: equipment ?? exercise.equipment ?? '' }
    instances.set(personalRecordInstanceKey(instance), instance)
  }
  return ambiguousExerciseIds([...instances.values()])
}

/** « +5 kg », « +2 reps » ; null sans écart positif (record de 1RM avec moins de charge). */
export function weekRecordDelta(hit: PersonalRecordHit): string | null {
  if (hit.previousBest == null) return null
  const value = hit.weightKg ?? hit.reps ?? hit.durationSeconds ?? 0
  return formatRecordDelta({
    ...hit,
    exerciseKey: hit.exerciseId,
    name: hit.exerciseName,
    delta: Math.round((value - hit.previousBest) * 10) / 10,
  })
}

export type WeekMeal = { logged_date: string; calories: number | null; protein_g: number | null }

export type WeekNutrition = {
  loggedDays: number
  /** Jours de la moyenne : la journée en cours est exclue, elle n'est pas finie. */
  averagedDays: number
  avgKcal: number | null
  avgProteinG: number | null
}

export function buildWeekNutrition(meals: readonly WeekMeal[], week: RecapWeek, now: Date): WeekNutrition {
  const today = toDateKey(now)
  const days = week.dayKeys
    .filter((day) => day <= today)
    .map((day) => {
      const entries = meals.filter((meal) => meal.logged_date === day)
      return {
        day,
        kcal: entries.reduce((sum, meal) => sum + Number(meal.calories ?? 0), 0),
        protein: entries.reduce((sum, meal) => sum + Number(meal.protein_g ?? 0), 0),
      }
    })
    .filter((day) => day.kcal > 0)
  const finished = days.filter((day) => day.day < today)
  const mean = (pick: (day: (typeof days)[number]) => number) =>
    finished.length > 0
      ? Math.round(finished.reduce((sum, day) => sum + pick(day), 0) / finished.length)
      : null
  return {
    loggedDays: days.length,
    averagedDays: finished.length,
    avgKcal: mean((day) => day.kcal),
    avgProteinG: mean((day) => day.protein),
  }
}

/** Même règle que le bilan du coach : dernière pesée de la semaine, comparée à la dernière d'avant. */
export function buildWeekWeight(
  entries: readonly { weight_kg: number; logged_at: string }[],
  week: RecapWeek,
): { latestKg: number; deltaKg: number | null; referenceAt: string | null } | null {
  // Trier ici : le cache des pesées change d'ordre après un ajout.
  const sorted = [...entries].sort((left, right) => Date.parse(left.logged_at) - Date.parse(right.logged_at))
  const own = sorted.filter((entry) => {
    const time = Date.parse(entry.logged_at)
    return time >= week.start.getTime() && time < week.end.getTime()
  })
  const latest = own.at(-1)
  if (!latest) return null
  const reference =
    sorted.filter((entry) => Date.parse(entry.logged_at) < week.start.getTime()).at(-1) ??
    (own.length > 1 ? own[0]! : null)
  const latestKg = Number(latest.weight_kg)
  return {
    latestKg,
    referenceAt: reference?.logged_at ?? null,
    deltaKg: reference ? Math.round((latestKg - Number(reference.weight_kg)) * 10) / 10 : null,
  }
}
