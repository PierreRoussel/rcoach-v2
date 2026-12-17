import type { ActiveExerciseEntry } from '@/lib/workout/active-store'
import type { CoachPrescription } from '@/lib/coach/prescription-types'
import { normalizeCoachOverlay } from '@/lib/coach/prescription-overlay'
import { defaultLineEquipment } from '@/lib/workout/exercise-instance-key'

export function coachPrescriptionToActiveExercises(
  prescription: CoachPrescription,
  defaultRestSeconds = 90,
): ActiveExerciseEntry[] {
  const sorted = [...prescription.coach_prescription_exercises].sort(
    (a, b) => a.sort_order - b.sort_order,
  )

  return sorted.map((line) => {
    const exercise = line.exercise
    // Colonne de ligne présente (base migrée) : prioritaire ; sinon le catalogue (comportement historique).
    const equipment =
      line.equipment ??
      exercise?.equipment ??
      defaultLineEquipment(exercise ?? { id: line.exercise_id, name: 'Exercice' })

    const sets = [...(line.coach_prescription_sets ?? [])]
      .sort((a, b) => a.set_index - b.set_index)
      .map((set) => ({
        setIndex: set.set_index,
        setType: set.set_type,
        weightKg: set.weight_kg ?? null,
        reps: set.reps ?? null,
        durationSeconds: null,
        restSeconds: set.rest_seconds ?? defaultRestSeconds,
        completedAt: null,
        rpe: null,
        targetRpe:
          set.target_rpe != null && !Number.isNaN(Number(set.target_rpe))
            ? Number(set.target_rpe)
            : null,
      }))

    return {
      exerciseId: line.exercise_id,
      exerciseName: exercise?.name ?? 'Exercice',
      exerciseNameFr: exercise?.name_fr ?? null,
      muscleGroup: exercise?.muscle_group ?? null,
      secondaryMuscleGroups: exercise?.secondary_muscle_groups ?? [],
      equipment,
      trackingMode: line.tracking_mode ?? exercise?.tracking_mode ?? null,
      supersetId: null,
      emomGroupId: null,
      targetReps: null,
      targetWeightKg: null,
      defaultRestSeconds,
      coachOverlay: normalizeCoachOverlay({
        prescriptionExerciseId: line.id ?? null,
        coachComment: line.coach_comment ?? null,
        illustrationFileId: line.illustration_file_id ?? null,
        illustrationSource: line.illustration_source ?? null,
      }),
      sets,
    }
  })
}