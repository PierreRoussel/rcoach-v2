import { parsePlannedLoads, type PlannedLoads } from '@/lib/schedule/planned-loads'
import { getCurrentExerciseMergeMap, remapExerciseIdsDeep } from '@/lib/workout/exercise-merge-map'

/** Exercices fusionnés depuis l'enregistrement : on suit leur nouvelle fiche. */
export function remapPlannedLoads(planned: PlannedLoads | null | undefined): PlannedLoads | null {
  return planned
    ? parsePlannedLoads(remapExerciseIdsDeep(planned, getCurrentExerciseMergeMap()))
    : null
}
