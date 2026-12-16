import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

export type ProgramDayDraft = {
  name: string
  exercises: Array<{
    exerciseId: string
    equipment: string | null
    targetSets: number
    targetReps: string | null
  }>
}

/** « 8 », « 8-12 » ou « 30s » à partir des séries de travail ; `null` si rien d'exploitable. */
export function summarizeTargetReps(
  sets: ProgramTemplateSnapshot['exercises'][number]['sets'],
): string | null {
  const reps = sets.map((set) => set.reps).filter((value): value is number => value != null && value > 0)
  if (reps.length > 0) {
    const min = Math.min(...reps)
    const max = Math.max(...reps)
    return min === max ? String(min) : `${min}-${max}`
  }
  const durations = sets
    .map((set) => set.durationSeconds)
    .filter((value): value is number => value != null && value > 0)
  if (durations.length > 0) {
    const min = Math.min(...durations)
    const max = Math.max(...durations)
    return min === max ? `${min}s` : `${min}-${max}s`
  }
  return null
}

/**
 * Programme « template » (jours nommés, séries cibles) : une séance importée devient
 * un jour, chaque exercice gardant ses séries de travail (échauffements exclus).
 */
export function programDayFromTemplateSnapshot(snapshot: ProgramTemplateSnapshot): ProgramDayDraft {
  return {
    name: snapshot.name.trim() || 'Séance importée',
    exercises: snapshot.exercises.map((exercise) => {
      const working = exercise.sets.filter((set) => set.setType !== 'warmup')
      const counted = working.length > 0 ? working : exercise.sets
      return {
        exerciseId: exercise.exerciseId,
        equipment: exercise.equipment,
        targetSets: Math.max(1, counted.length),
        targetReps: summarizeTargetReps(counted),
      }
    }),
  }
}
