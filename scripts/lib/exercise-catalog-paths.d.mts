export type ExerciseCatalogRow = {
  id: string
  name: string
  name_fr?: string | null
  muscle_group: string
}

export const EXERCISE_CATALOG_GROUP_PATHS: string[]
export const CATALOG_PAGE_SIZE: number

export function exerciseDetailPaths(groupRows: readonly ExerciseCatalogRow[]): string[]
export function fetchAllGroupRows<T>(
  fetchPage: (offset: number) => Promise<T[]>,
  pageSize?: number,
  maxPages?: number,
): Promise<T[]>
export function withRetries<T>(task: () => Promise<T>, attempts?: number, delayMs?: number): Promise<T>
export function fetchExerciseCatalogPrerenderPaths(): Promise<string[]>
