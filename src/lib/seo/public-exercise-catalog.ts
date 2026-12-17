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

const DEFAULT_LIMIT = 100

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

export async function fetchPublicExerciseCatalog(options?: {
  muscleGroup?: MuscleGroup | null
  exerciseId?: string | null
  limit?: number
  offset?: number
}): Promise<PublicExerciseCatalogItem[]> {
  try {
    const data = await publicGraphqlRequest<{
      list_public_exercises: { value: unknown }
    }>(LIST_PUBLIC_EXERCISES_CATALOG, {
      muscleGroup: options?.muscleGroup ?? null,
      exerciseId: options?.exerciseId ?? null,
      limit: options?.limit ?? DEFAULT_LIMIT,
      offset: options?.offset ?? 0,
    })

    const rows = parseCatalogJson(data.list_public_exercises?.value)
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
  } catch (error) {
    if (isGraphqlMissingFieldError(error, 'list_public_exercises')) {
      return []
    }

    throw error
  }
}

export async function fetchPublicExerciseCatalogForGroupSlug(
  groupSlug: string,
): Promise<PublicExerciseCatalogItem[]> {
  const muscleGroup = muscleGroupFromSlug(groupSlug)
  if (!muscleGroup) {
    return []
  }

  return fetchPublicExerciseCatalog({ muscleGroup })
}

/** Fiche demandée + les fiches de son groupe (maillage « autres exercices »), en une requête. */
export async function resolvePublicExerciseDetailWithGroup(
  groupSlug: string,
  exerciseSlug: string,
): Promise<{ exercise: PublicExerciseCatalogItem | null; group: PublicExerciseCatalogItem[] }> {
  const muscleGroup = muscleGroupFromSlug(groupSlug)
  if (!muscleGroup) {
    return { exercise: null, group: [] }
  }

  const inGroup = await fetchPublicExerciseCatalog({ muscleGroup })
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