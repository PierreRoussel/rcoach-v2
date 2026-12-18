import { publicGraphqlRequest } from '@/lib/graphql/public-request'
import { LIST_PUBLIC_EXERCISES_CATALOG } from '@/lib/graphql/operations'
import {
  assignUniqueExerciseSlugs,
  exerciseCatalogPath,
  exerciseDisplayNameFr,
  shortExerciseIdSuffix,
} from '@/lib/seo/exercise-slugs'
import { slugifyFr } from '@/lib/seo/slugify-fr'
import { muscleGroupFromSlug } from '@/lib/seo/muscle-group-slugs'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'

export function publicExerciseDisplayName(item: PublicExerciseCatalogItem): string {
  return exerciseDisplayNameFr({ name: item.name, name_fr: item.nameFr })
}

export type PublicExerciseCatalogItem = {
  id: string
  name: string
  nameFr: string | null
  muscleGroup: MuscleGroup
  equipment: string
  descriptionFr: string | null
  coachingCues: unknown
  demoFileId: string | null
  demoPosterFileId: string | null
  contentStatus: string
  catalogSlug?: string
}

/**
 * Taille de page de la RPC `list_public_exercises` : elle plafonne `p_limit` à
 * 200 (migration 1765650000000). Une page de plus est demandée tant que la
 * précédente est pleine.
 */
export const PUBLIC_CATALOG_PAGE_SIZE = 200
/** Garde-fou de la boucle de pages (25 × 200 = 5 000 fiches par groupe). */
export const PUBLIC_CATALOG_MAX_PAGES = 25

function parseCatalogRow(raw: unknown): PublicExerciseCatalogItem | null {
  if (!raw || typeof raw !== 'object') {
    return null
  }

  const row = raw as Record<string, unknown>
  const id = typeof row.id === 'string' ? row.id : null
  const name = typeof row.name === 'string' ? row.name : null
  const muscleGroup = typeof row.muscleGroup === 'string' ? row.muscleGroup : null

  if (!id || !name || !muscleGroup) {
    return null
  }

  return {
    id,
    name,
    nameFr: typeof row.nameFr === 'string' ? row.nameFr : null,
    muscleGroup: muscleGroup as MuscleGroup,
    equipment: typeof row.equipment === 'string' ? row.equipment : 'other',
    descriptionFr: typeof row.descriptionFr === 'string' ? row.descriptionFr : null,
    coachingCues: row.coachingCues ?? null,
    demoFileId: typeof row.demoFileId === 'string' ? row.demoFileId : null,
    demoPosterFileId:
      typeof row.demoPosterFileId === 'string' ? row.demoPosterFileId : null,
    contentStatus:
      typeof row.contentStatus === 'string' ? row.contentStatus : 'partial',
  }
}

function parseCatalogJson(value: unknown): PublicExerciseCatalogItem[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .map((entry) => parseCatalogRow(entry))
    .filter((entry): entry is PublicExerciseCatalogItem => entry != null)
}

type CatalogQuery = {
  muscleGroup?: MuscleGroup | null
  exerciseId?: string | null
}

/** Une page brute de la RPC, sans slugs (à calculer sur la liste complète). */
export async function fetchPublicExerciseCatalogRows(
  query: CatalogQuery & { limit: number; offset: number },
): Promise<PublicExerciseCatalogItem[]> {
  try {
    const data = await publicGraphqlRequest<{
      list_public_exercises: { value: unknown }
    }>(LIST_PUBLIC_EXERCISES_CATALOG, {
      muscleGroup: query.muscleGroup ?? null,
      exerciseId: query.exerciseId ?? null,
      limit: query.limit,
      offset: query.offset,
    })

    return parseCatalogJson(data.list_public_exercises?.value)
  } catch (error) {
    if (isGraphqlMissingFieldError(error, 'list_public_exercises')) {
      return []
    }

    throw error
  }
}

/** Slugs uniques (par groupe musculaire) dans l'ordre renvoyé par la RPC. */
export function withPublicCatalogSlugs(
  rows: PublicExerciseCatalogItem[],
): PublicExerciseCatalogItem[] {
  return assignUniqueExerciseSlugs(
    rows.map((row) => ({
      id: row.id,
      name: row.name,
      name_fr: row.nameFr,
      muscle_group: row.muscleGroup,
    })),
  ).map((slugRow, index) => ({
    ...rows[index]!,
    catalogSlug: slugRow.catalogSlug,
  }))
}

/**
 * Enchaîne les pages (`offset` croissant) jusqu'à une page incomplète. Une page
 * vide ou le garde-fou `maxPages` arrêtent aussi la boucle.
 */
export async function collectCatalogPages<T>(
  fetchPage: (offset: number, limit: number) => Promise<T[]>,
  pageSize = PUBLIC_CATALOG_PAGE_SIZE,
  maxPages = PUBLIC_CATALOG_MAX_PAGES,
): Promise<T[]> {
  const rows: T[] = []
  for (let page = 0; page < maxPages; page += 1) {
    const batch = await fetchPage(rows.length, pageSize)
    rows.push(...batch)
    if (batch.length < pageSize) {
      break
    }
  }
  return rows
}

/** Une page du catalogue public (hub `/exercices`, « Afficher plus »). */
export async function fetchPublicExerciseCatalog(
  options?: CatalogQuery & { limit?: number; offset?: number },
): Promise<PublicExerciseCatalogItem[]> {
  const rows = await fetchPublicExerciseCatalogRows({
    muscleGroup: options?.muscleGroup,
    exerciseId: options?.exerciseId,
    limit: options?.limit ?? PUBLIC_CATALOG_PAGE_SIZE,
    offset: options?.offset ?? 0,
  })
  return withPublicCatalogSlugs(rows)
}

/**
 * Toutes les fiches d'un filtre (un groupe musculaire), page par page : les
 * groupes dépassent la taille d'une page (jambes : 179 fiches).
 */
export async function fetchAllPublicExerciseCatalog(
  query: CatalogQuery,
): Promise<PublicExerciseCatalogItem[]> {
  const rows = await collectCatalogPages((offset, limit) =>
    fetchPublicExerciseCatalogRows({ ...query, limit, offset }),
  )
  return withPublicCatalogSlugs(rows)
}

export async function fetchPublicExerciseCatalogForGroupSlug(
  groupSlug: string,
): Promise<PublicExerciseCatalogItem[]> {
  const muscleGroup = muscleGroupFromSlug(groupSlug)
  if (!muscleGroup) {
    return []
  }

  return fetchAllPublicExerciseCatalog({ muscleGroup })
}

/** Fiche demandée + toutes les fiches de son groupe (maillage « autres exercices »). */
export async function resolvePublicExerciseDetailWithGroup(
  groupSlug: string,
  exerciseSlug: string,
): Promise<{ exercise: PublicExerciseCatalogItem | null; group: PublicExerciseCatalogItem[] }> {
  const muscleGroup = muscleGroupFromSlug(groupSlug)
  if (!muscleGroup) {
    return { exercise: null, group: [] }
  }

  const inGroup = await fetchAllPublicExerciseCatalog({ muscleGroup })
  const exercise =
    inGroup.find((item) => item.catalogSlug === exerciseSlug) ??
    inGroup.find((item) => legacyExerciseSlugs(item).includes(exerciseSlug)) ??
    null
  return { exercise, group: inGroup }
}

/**
 * Anciennes URL : avant l'ajout de son nom FR, une fiche avait pour slug son nom
 * anglais (avec ou sans suffixe d'id). On continue de les résoudre.
 */
export function legacyExerciseSlugs(
  item: Pick<PublicExerciseCatalogItem, 'id' | 'name'>,
): string[] {
  const base = slugifyFr(item.name)
  if (!base) {
    return []
  }

  return [base, `${base}-${shortExerciseIdSuffix(item.id)}`]
}

export function publicExerciseCatalogPaths(
  exercises: PublicExerciseCatalogItem[],
): string[] {
  return exercises.map((exercise) =>
    exerciseCatalogPath(
      {
        name: exercise.name,
        name_fr: exercise.nameFr,
        muscle_group: exercise.muscleGroup,
      },
      exercise.catalogSlug,
    ),
  )
}