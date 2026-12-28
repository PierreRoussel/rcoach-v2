import type { CoachPrescriptionExercise } from '@/lib/coach/prescription-types'
import { toPlannedSet, type PlannedLine, type PlannedSet } from '@/lib/schedule/planned-loads'

/** Ligne de prescription au format de l'éditeur de séries, partagé avec les charges par date. */
export function prescriptionToPlannedLine(line: CoachPrescriptionExercise): PlannedLine {
  return {
    exerciseId: line.exercise_id,
    exerciseName: line.exercise?.name_fr?.trim() || line.exercise?.name || null,
    equipment: line.equipment ?? line.exercise?.equipment ?? null,
    sets: [...(line.coach_prescription_sets ?? [])]
      .sort((a, b) => a.set_index - b.set_index)
      .map((set) =>
        toPlannedSet({
          setType: set.set_type,
          weightKg: set.weight_kg,
          reps: set.reps,
          restSeconds: set.rest_seconds,
          targetRpe: set.target_rpe,
        }),
      ),
  }
}

export function toPrescriptionSetInputs(exerciseLineId: string, sets: PlannedSet[]) {
  return sets.map((set, index) => ({
    prescription_exercise_id: exerciseLineId,
    set_index: index,
    set_type: set.setType,
    weight_kg: set.weightKg,
    reps: set.reps,
    rest_seconds: set.restSeconds,
    target_rpe: set.targetRpe,
  }))
}
