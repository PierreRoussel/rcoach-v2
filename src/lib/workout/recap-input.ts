/**
 * Adaptateurs vers le format d'entrée de `recap-metrics` (séance active ou relue en base).
 */
import type {
  RecentWorkoutHeartRateRow,
  WorkoutDetail,
  WorkoutSummary,
} from '@/lib/graphql/operations'
import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'
import { ambiguousExerciseIds, formatExerciseInstanceLabel } from '@/lib/workout/exercise-labels'
import type {
  HeartRateHistoryEntry,
  RecapExerciseInput,
  RecapHistoryWorkout,
  RecapWorkoutInput,
} from '@/lib/workout/recap-metrics'

type SummaryExercise = WorkoutSummary['workout_exercises'][number]
type DetailSet = WorkoutDetail['workout_exercises'][number]['sets'][number]

function displayName(exercise: { name: string; name_fr?: string | null } | null) {
  if (!exercise) {
    return 'Exercice supprimé'
  }
  return exercise.name_fr?.trim() || exercise.name
}

function summaryExerciseKey(entry: SummaryExercise) {
  return exerciseInstanceKey(
    entry.exercise?.id ?? entry.id,
    entry.equipment ?? entry.exercise?.equipment ?? null,
  )
}

/** Horodatages des séries relus en base (clé : `workoutExerciseId:setIndex`). */
export type SetCompletedAtMap = Map<string, string | null>

export function summaryToRecapInput(
  workout: (WorkoutSummary | WorkoutDetail) & { session_mode?: string | null },
  completedAt?: SetCompletedAtMap,
): RecapHistoryWorkout {
  const ambiguousIds = ambiguousExerciseIds(
    workout.workout_exercises.map((entry) => ({ exerciseId: entry.exercise?.id })),
  )
  return {
    id: workout.id,
    title: workout.title,
    startedAt: workout.started_at,
    endedAt: workout.ended_at ?? workout.started_at,
    sessionMode: workout.session_mode ?? null,
    templateId: workout.workout_template_id ?? null,
    exercises: workout.workout_exercises.map(
      (entry): RecapExerciseInput => ({
        key: summaryExerciseKey(entry),
        exerciseId: entry.exercise?.id ?? entry.id,
        name: entry.exercise
          ? formatExerciseInstanceLabel(
              displayName(entry.exercise),
              entry.equipment ?? entry.exercise.equipment,
              { disambiguate: ambiguousIds.has(entry.exercise.id) },
            )
          : displayName(null),
        sets: entry.sets.map((set) => ({
          weightKg: set.weight_kg,
          reps: set.reps,
          durationSeconds: (set as Partial<DetailSet>).duration_seconds ?? null,
          setType: set.set_type,
          completedAt: completedAt?.get(`${entry.id}:${set.set_index}`) ?? null,
        })),
      }),
    ),
  }
}

/** Séances allégées exclues : les comparer donnerait une fausse progression. */
export function historyToRecapInputs(workouts: WorkoutSummary[]): RecapHistoryWorkout[] {
  return workouts.filter((workout) => !workout.adjustment).map((workout) => summaryToRecapInput(workout))
}

type DraftExercise = {
  exerciseId: string
  exerciseName: string
  exerciseNameFr?: string | null
  equipment?: string | null
  sets: Array<{
    weightKg?: number | null
    reps?: number | null
    durationSeconds?: number | null
    setType?: string | null
    completedAt?: string | null
  }>
}

export function draftToRecapInput(draft: {
  title: string
  startedAt: string
  endedAt: string
  sessionMode?: string | null
  templateId?: string | null
  exercises: DraftExercise[]
}): RecapWorkoutInput {
  const ambiguousIds = ambiguousExerciseIds(draft.exercises)
  return {
    title: draft.title,
    startedAt: draft.startedAt,
    endedAt: draft.endedAt,
    sessionMode: draft.sessionMode ?? null,
    templateId: draft.templateId ?? null,
    exercises: draft.exercises.map((exercise) => ({
      key: exerciseInstanceKey(exercise.exerciseId, exercise.equipment ?? null),
      exerciseId: exercise.exerciseId,
      name: formatExerciseInstanceLabel(
        exercise.exerciseNameFr?.trim() || exercise.exerciseName,
        exercise.equipment,
        { disambiguate: ambiguousIds.has(exercise.exerciseId) },
      ),
      sets: exercise.sets.map((set) => ({
        weightKg: set.weightKg ?? null,
        reps: set.reps ?? null,
        durationSeconds: set.durationSeconds ?? null,
        setType: set.setType ?? 'normal',
        completedAt: set.completedAt ?? null,
      })),
    })),
  }
}

/** Hasura renvoie `integer[]` en tableau JSON ou en littéral Postgres « {1,2} ». */
export function parsePgIntArray(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.map((item) => Number(item)).filter((item) => Number.isFinite(item))
  }
  if (typeof value === 'string') {
    const inner = value.trim().replace(/^\{|\}$/g, '')
    if (!inner) {
      return []
    }
    return inner
      .split(',')
      .map((item) => Number(item.trim()))
      .filter((item) => Number.isFinite(item))
  }
  return []
}

export function toPgIntArray(values: number[]) {
  return `{${values.map((value) => Math.round(value)).join(',')}}`
}

/** Lignes workout_heart_rate récentes → historique FC pour la comparaison Effort. */
export function recentHeartRateRowsToHistory(
  rows: RecentWorkoutHeartRateRow[],
): HeartRateHistoryEntry[] {
  return rows.flatMap((row) =>
    row.workout
      ? [
          {
            workoutId: row.workout_id,
            startedAt: row.workout.started_at,
            perMinute: parsePgIntArray(row.per_minute),
            maxHeartRate: row.reference_max_bpm ?? undefined,
          },
        ]
      : [],
  )
}
