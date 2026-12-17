import type { TemplateExerciseDraft } from '@/hooks/useWorkoutTemplates'
import { DEFAULT_GLOBAL_REST_SECONDS } from '@/hooks/useWorkoutTemplates'
import type { WorkoutDetail, WorkoutSummary } from '@/lib/graphql/operations'

const MAX_TEMPLATE_WEIGHT_KG = 9999.99

function toNumberOrNull(value: unknown): number | null {
  if (value == null || value === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function toRepsOrNull(value: unknown): number | null {
  const parsed = toNumberOrNull(value)
  if (parsed == null) {
    return null
  }

  return Math.max(0, Math.round(parsed))
}

function toWeightOrNull(value: unknown): number | null {
  const parsed = toNumberOrNull(value)
  if (parsed == null) {
    return null
  }

  return Math.min(MAX_TEMPLATE_WEIGHT_KG, Math.max(0, Math.round(parsed * 100) / 100))
}

export function workoutToTemplateExercises(
  workout: WorkoutDetail | WorkoutSummary,
  defaultRestSeconds = DEFAULT_GLOBAL_REST_SECONDS,
): TemplateExerciseDraft[] {
  return workout.workout_exercises.flatMap((entry) => {
    const exercise = entry.exercise
    if (!exercise?.id) {
      return []
    }

    const sortedSets = [...entry.sets].sort((left, right) => left.set_index - right.set_index)
    const sets =
      sortedSets.length > 0
        ? sortedSets.map((set, index) => ({
            setIndex: index,
            weightKg: toWeightOrNull(set.weight_kg),
            reps: toRepsOrNull(set.reps),
            restSeconds: defaultRestSeconds,
            usesGlobalRest: true,
          }))
        : [
            {
              setIndex: 0,
              weightKg: null,
              reps: null,
              restSeconds: defaultRestSeconds,
              usesGlobalRest: true,
            },
          ]

    return [
      {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        exerciseNameFr: exercise.name_fr ?? null,
        muscleGroup: exercise.muscle_group,
        secondaryMuscleGroups: exercise.secondary_muscle_groups ?? [],
        equipment: entry.equipment ?? exercise.equipment,
        trackingMode: entry.tracking_mode ?? null,
        supersetId: null,
        defaultRestSeconds,
        sets,
      },
    ]
  })
}
