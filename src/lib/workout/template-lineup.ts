import type { TemplateExerciseDraft } from '@/hooks/useWorkoutTemplates'
import type { ActiveExerciseEntry } from '@/lib/workout/active-store'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'

export type TemplateExerciseLineSnapshot = {
  exerciseId: string
  exerciseName: string
  exerciseNameFr?: string | null
  /** Absent dans les brouillons d'une version précédente → non comparé. */
  equipment?: string | null
}

export type TemplateLineupComparisonRow = {
  before: TemplateExerciseLineSnapshot | null
  after: TemplateExerciseLineSnapshot | null
}

type ExerciseLineupSource = Pick<
  ActiveExerciseEntry,
  'exerciseId' | 'exerciseName' | 'exerciseNameFr' | 'equipment'
>

export function snapshotExerciseLineup(
  exercises: ExerciseLineupSource[],
): TemplateExerciseLineSnapshot[] {
  return exercises.map((exercise) => ({
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    exerciseNameFr: exercise.exerciseNameFr ?? null,
    equipment: exercise.equipment ?? null,
  }))
}

export function snapshotFromTemplateDrafts(
  exercises: TemplateExerciseDraft[],
): TemplateExerciseLineSnapshot[] {
  return snapshotExerciseLineup(exercises)
}

/** Même ligne : même mouvement et même équipement (non comparé si l'un des deux est absent). */
export function sameTemplateLine(
  before: TemplateExerciseLineSnapshot,
  after: TemplateExerciseLineSnapshot,
): boolean {
  if (before.exerciseId !== after.exerciseId) {
    return false
  }
  if (before.equipment == null || after.equipment == null) {
    return true
  }
  return (
    normalizeInstanceEquipment(before.equipment) ===
    normalizeInstanceEquipment(after.equipment)
  )
}

export function templateLineupChanged(
  before: TemplateExerciseLineSnapshot[],
  after: TemplateExerciseLineSnapshot[],
): boolean {
  if (before.length !== after.length) {
    return true
  }

  return before.some((exercise, index) => {
    const next = after[index]
    return !next || !sameTemplateLine(exercise, next)
  })
}

export function buildTemplateLineupComparison(
  before: TemplateExerciseLineSnapshot[],
  after: TemplateExerciseLineSnapshot[],
): TemplateLineupComparisonRow[] {
  const rowCount = Math.max(before.length, after.length)

  return Array.from({ length: rowCount }, (_, index) => ({
    before: before[index] ?? null,
    after: after[index] ?? null,
  }))
}

export function isTemplateLineupComparisonRowChanged(
  row: TemplateLineupComparisonRow,
): boolean {
  if (!row.before || !row.after) {
    return true
  }

  return !sameTemplateLine(row.before, row.after)
}
