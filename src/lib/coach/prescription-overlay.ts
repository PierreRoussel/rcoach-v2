import type { ActiveExerciseEntry, ActiveSet } from '@/lib/workout/active-store'
import type { CoachExerciseOverlay, CoachPrescription } from '@/lib/coach/prescription-types'

export function hasCoachExerciseOverlay(
  exercise: Pick<ActiveExerciseEntry, 'coachOverlay'>,
): boolean {
  const overlay = exercise.coachOverlay
  if (!overlay) {
    return false
  }

  const hasComment = Boolean(overlay.coachComment?.trim())
  const hasIllustration = Boolean(overlay.illustrationFileId)
  return hasComment || hasIllustration
}

export function prescriptionHasTargetRpe(prescription: CoachPrescription): boolean {
  return prescription.coach_prescription_exercises.some((line) =>
  line.coach_prescription_sets?.some(
    (set) => set.target_rpe != null && !Number.isNaN(Number(set.target_rpe)),
  ),
  )
}

export function activeExercisesHaveCoachTargetRpe(
  exercises: ActiveExerciseEntry[],
): boolean {
  return exercises.some((exercise) =>
    exercise.sets.some((set) => set.targetRpe != null),
  )
}

export function mergeCoachOverlayOnSet(
  set: ActiveSet,
  targetRpe?: number | null,
): ActiveSet {
  if (targetRpe == null) {
    return set
  }

  return { ...set, targetRpe }
}

export function normalizeCoachOverlay(
  overlay: CoachExerciseOverlay | null | undefined,
): CoachExerciseOverlay | undefined {
  if (!overlay) {
    return undefined
  }

  const comment = overlay.coachComment?.trim() || null
  const illustrationFileId = overlay.illustrationFileId ?? null
  if (!comment && !illustrationFileId) {
    return undefined
  }

  return {
    prescriptionExerciseId: overlay.prescriptionExerciseId ?? null,
    coachComment: comment,
    illustrationFileId,
    illustrationSource: overlay.illustrationSource ?? null,
  }
}