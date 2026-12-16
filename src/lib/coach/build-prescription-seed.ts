import type { Program, WorkoutTemplate } from '@/lib/graphql/operations'
import type {
  CoachIllustrationSource,
  CoachPrescriptionExercise,
  CoachPrescriptionSet,
} from '@/lib/coach/prescription-types'

function parseTargetRepsCount(targetReps: string | null | undefined): number {
  if (!targetReps?.trim()) {
    return 10
  }

  const match = targetReps.match(/\d+/)
  return match ? Number(match[0]) : 10
}

export function buildPrescriptionExercisesFromProgramDay(
  program: Program,
  programDayId: string,
  defaultRestSeconds = 90,
): Omit<CoachPrescriptionExercise, 'id'>[] {
  const day = program.program_days.find((item) => item.id === programDayId)
  if (!day) {
    return []
  }

  return day.program_exercises.map((line, index) => {
    const setCount = Math.max(1, line.target_sets ?? 3)
    const reps = parseTargetRepsCount(line.target_reps)
    const sets: CoachPrescriptionSet[] = Array.from({ length: setCount }, (_, setIndex) => ({
      set_index: setIndex,
      weight_kg: null,
      reps,
      rest_seconds: defaultRestSeconds,
      set_type: 'normal',
      target_rpe: null,
    }))

    return {
      sort_order: line.sort_order ?? index,
      exercise_id: line.exercise.id,
      template_exercise_id: null,
      equipment: line.equipment ?? null,
      tracking_mode: line.tracking_mode ?? null,
      coach_comment: line.notes?.trim() || null,
      illustration_file_id: null,
      illustration_source: null as CoachIllustrationSource | null,
      coach_prescription_sets: sets,
      exercise: line.exercise,
    }
  })
}

export function buildPrescriptionExercisesFromWorkoutTemplate(
  template: WorkoutTemplate,
): Omit<CoachPrescriptionExercise, 'id'>[] {
  const defaultRest = template.default_rest_seconds ?? 90

  return template.workout_template_exercises.map((line, index) => {
    const sets: CoachPrescriptionSet[] =
      line.workout_template_sets?.map((set) => ({
        set_index: set.set_index,
        weight_kg: set.weight_kg ?? null,
        reps: set.reps ?? null,
        rest_seconds: set.rest_seconds ?? defaultRest,
        set_type: toPrescriptionSetType(set.set_type),
        target_rpe: null,
      })) ?? []

    return {
      sort_order: line.sort_order ?? index,
      exercise_id: line.exercise_id ?? line.exercise?.id ?? '',
      template_exercise_id: line.id,
      equipment: line.equipment ?? null,
      tracking_mode: line.tracking_mode ?? null,
      coach_comment: null,
      illustration_file_id: null,
      illustration_source: null,
      coach_prescription_sets: sets,
      exercise: line.exercise
        ? {
            id: line.exercise.id,
            name: line.exercise.name,
            name_fr: line.exercise.name_fr ?? null,
            muscle_group: line.exercise.muscle_group ?? null,
            equipment: line.exercise.equipment ?? null,
          }
        : null,
    }
  })
}
function toPrescriptionSetType(value: string | null | undefined): CoachPrescriptionSet['set_type'] {
  return value === 'warmup' || value === 'failure' ? value : 'normal'
}
