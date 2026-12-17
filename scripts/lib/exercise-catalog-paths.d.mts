export type ExerciseCatalogRow = {
  id: string
  name: string
  name_fr?: string | null
  muscle_group: string
}

export const EXERCISE_CATALOG_GROUP_PATHS: string[]

export function exerciseDetailPaths(groupRows: readonly ExerciseCatalogRow[]): string[]
export function fetchExerciseCatalogPrerenderPaths(): Promise<string[]>
