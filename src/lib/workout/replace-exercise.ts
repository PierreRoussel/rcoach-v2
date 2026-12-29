import type { TemplateExerciseDraft } from '@/hooks/useWorkoutTemplates'
import type { ActiveExerciseEntry } from '@/lib/workout/active-store'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'

export type ReplaceExerciseSelection = {
  id: string
  name: string
  name_fr?: string | null
  muscle_group?: string | null
  secondary_muscle_groups?: string[] | null
  equipment?: string | null
  tracking_mode?: string | null
}

export function replaceActiveExercise(
  current: ActiveExerciseEntry,
  exercise: ReplaceExerciseSelection,
): ActiveExerciseEntry {
  return {
    ...current,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    exerciseNameFr: exercise.name_fr ?? null,
    muscleGroup: exercise.muscle_group ?? null,
    equipment: exercise.equipment ?? null,
    trackingMode: exercise.tracking_mode ?? null,
    plannedSets: undefined,
    plannedTarget: undefined,
    sets: current.sets.map((set) => ({
      ...set,
      plannedIndex: undefined,
      completedAt: null,
    })),
  }
}

export function replaceTemplateExercise(
  current: TemplateExerciseDraft,
  exercise: ReplaceExerciseSelection,
): TemplateExerciseDraft {
  return {
    ...current,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    exerciseNameFr: exercise.name_fr ?? null,
    muscleGroup: exercise.muscle_group ?? null,
    secondaryMuscleGroups: exercise.secondary_muscle_groups ?? [],
    equipment: exercise.equipment ?? null,
    trackingMode: exercise.tracking_mode ?? null,
  }
}

export function setActiveExerciseEquipment(
  current: ActiveExerciseEntry,
  equipment: string,
  catalog?: ReplaceExerciseSelection | null,
): ActiveExerciseEntry {
  const normalized = normalizeInstanceEquipment(equipment)
  if (catalog) {
    return {
      ...current,
      exerciseId: catalog.id,
      exerciseName: catalog.name,
      exerciseNameFr: catalog.name_fr ?? null,
      muscleGroup: catalog.muscle_group ?? null,
      equipment: normalized,
      // Keep instance override; catalogue only fills a missing mode.
      trackingMode: current.trackingMode ?? catalog.tracking_mode ?? null,
    }
  }

  return {
    ...current,
    equipment: normalized,
  }
}

export function setActiveExerciseTrackingMode(
  current: ActiveExerciseEntry,
  trackingMode: string,
): ActiveExerciseEntry {
  return {
    ...current,
    trackingMode,
  }
}

export function setTemplateExerciseTrackingMode(
  current: TemplateExerciseDraft,
  trackingMode: string,
): TemplateExerciseDraft {
  return {
    ...current,
    trackingMode,
  }
}

export function setTemplateExerciseEquipment(
  current: TemplateExerciseDraft,
  equipment: string,
  catalog?: ReplaceExerciseSelection | null,
): TemplateExerciseDraft {
  const normalized = normalizeInstanceEquipment(equipment)
  if (catalog) {
    return {
      ...current,
      exerciseId: catalog.id,
      exerciseName: catalog.name,
      exerciseNameFr: catalog.name_fr ?? null,
      muscleGroup: catalog.muscle_group ?? null,
      secondaryMuscleGroups: catalog.secondary_muscle_groups ?? [],
      equipment: normalized,
      trackingMode: current.trackingMode ?? catalog.tracking_mode ?? null,
    }
  }

  return {
    ...current,
    equipment: normalized,
  }
}
