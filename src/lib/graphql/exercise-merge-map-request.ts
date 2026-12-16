import {
  LIST_EXERCISE_MERGE_MAP,
  LIST_EXERCISE_MERGE_MAP_LEGACY,
} from '@/lib/graphql/operations'
import { createSchemaFlag } from '@/lib/graphql/schema-fallback-reprobe'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import type { ExerciseMergeRow } from '@/lib/workout/exercise-merge-map'

type MergeMapSchemaEvent = 'reprobe' | 'recover'
const listeners = new Set<(event: MergeMapSchemaEvent) => void>()

function emit(event: MergeMapSchemaEvent) {
  for (const listener of listeners) {
    listener(event)
  }
}

/** Repli dédié `exercise_merge_map.old_equipment|old_tracking_mode` (drapeau propre). */
const mergeMapFrozenFlag = createSchemaFlag({
  onReprobe: () => emit('reprobe'),
  onRecover: () => emit('recover'),
})

/** `reprobe` : relancer la requête ; `recover` : colonnes apparues → refetch + remap. */
export function subscribeMergeMapSchemaEvents(listener: (event: MergeMapSchemaEvent) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function isMergeMapFrozenSchemaAvailable() {
  return mergeMapFrozenFlag.isAvailable()
}

/** Test helper. */
export function resetMergeMapFrozenSchemaCache() {
  mergeMapFrozenFlag.reset()
}

function isFrozenColumnsMissing(error: unknown) {
  return (
    isGraphqlMissingFieldError(error, 'old_equipment') ||
    isGraphqlMissingFieldError(error, 'old_tracking_mode')
  )
}

type Run = <T>(query: string) => Promise<T>

async function runLegacy(run: Run): Promise<ExerciseMergeRow[]> {
  try {
    const data = await run<{ exercise_merge_map: ExerciseMergeRow[] }>(
      LIST_EXERCISE_MERGE_MAP_LEGACY,
    )
    return data.exercise_merge_map
  } catch (error) {
    // Table absente (très ancienne base) : pas de remap. Toute autre erreur remonte.
    if (isGraphqlMissingFieldError(error, 'exercise_merge_map')) {
      return []
    }
    throw error
  }
}

export async function fetchExerciseMergeMap(run: Run): Promise<ExerciseMergeRow[]> {
  if (!isMergeMapFrozenSchemaAvailable()) {
    return runLegacy(run)
  }
  try {
    const data = await run<{ exercise_merge_map: ExerciseMergeRow[] }>(LIST_EXERCISE_MERGE_MAP)
    mergeMapFrozenFlag.mark(true)
    return data.exercise_merge_map
  } catch (error) {
    if (isGraphqlMissingFieldError(error, 'exercise_merge_map')) {
      return []
    }
    if (!isFrozenColumnsMissing(error)) {
      throw error
    }
    mergeMapFrozenFlag.mark(false)
    return runLegacy(run)
  }
}
