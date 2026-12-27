import type {
  CatalogSessionTemplate,
  CatalogSessionTemplateV2Fields,
} from '@/lib/graphql/operations'
import { summarizeTemplateMuscleGroups } from '@/lib/catalog/session-template-muscle-summary'
import type { ManifestCatalogSessionTemplate } from '@/lib/catalog/session-template-types'
import {
  getManifestCatalogSessionTemplate,
  listManifestCatalogSessionTemplates,
} from '@/lib/catalog/session-templates-manifest'

/** Exercice utilisé pour illustrer la carte (nom anglais du catalogue + matériel de la ligne). */
export type CatalogCoverExercise = { name: string; equipment: string | null }

export type CatalogSessionTemplateView = {
  slug: string
  title: string
  description: string
  level: string
  durationMinutes: number | null
  goalTags: string[]
  muscleSummary: string
  source: 'remote' | 'manifest'
  /** Champs v2 (catégorie, visuel, facettes) : valeurs neutres tant que la migration n'est pas déployée. */
  categorySlug: string | null
  tagline: string | null
  equipment: string[]
  focusArea: string | null
  coverFileId: string | null
  isFeatured: boolean
  isPremium: boolean
  publishedAt: string | null
  exerciseCount: number
  exerciseNames: string[]
  coverExercises: CatalogCoverExercise[]
}

const EMPTY_V2_FIELDS = {
  categorySlug: null,
  tagline: null,
  equipment: [],
  focusArea: null,
  coverFileId: null,
  isFeatured: false,
  isPremium: false,
  publishedAt: null,
} satisfies Partial<CatalogSessionTemplateView>

function manifestToView(entry: ManifestCatalogSessionTemplate): CatalogSessionTemplateView {
  return {
    slug: entry.slug,
    title: entry.title_fr,
    description: entry.description_fr,
    level: entry.level,
    durationMinutes: entry.duration_minutes,
    goalTags: entry.goal_tags,
    muscleSummary: summarizeTemplateMuscleGroups(entry.exercises),
    source: 'manifest',
    ...EMPTY_V2_FIELDS,
    exerciseCount: entry.exercises.length,
    exerciseNames: entry.exercises.map((exercise) => exercise.name_fr),
    coverExercises: [],
  }
}

export function listCatalogSessionTemplateViewsFromManifest(): CatalogSessionTemplateView[] {
  return listManifestCatalogSessionTemplates().map(manifestToView)
}

export function getCatalogSessionTemplateViewFromManifest(
  slug: string,
): CatalogSessionTemplateView | undefined {
  const entry = getManifestCatalogSessionTemplate(slug)
  return entry ? manifestToView(entry) : undefined
}

type RemoteCatalogRow = Omit<CatalogSessionTemplate, 'source_workout_template'> &
  Partial<CatalogSessionTemplateV2Fields> & {
    source_workout_template?: {
      workout_template_exercises?: Array<{
        equipment?: string | null
        exercise?: {
          muscle_group?: string | null
          name?: string | null
          name_fr?: string | null
        } | null
      }>
    } | null
  }

export function catalogRemoteRowToView(row: RemoteCatalogRow): CatalogSessionTemplateView {
  const exercises = row.source_workout_template?.workout_template_exercises ?? []

  return {
    slug: row.slug,
    title: row.title_fr,
    description: row.description_fr ?? '',
    level: row.level,
    durationMinutes: row.duration_minutes,
    goalTags: row.goal_tags ?? [],
    muscleSummary: summarizeTemplateMuscleGroups(exercises),
    source: 'remote',
    categorySlug: row.category_slug ?? null,
    tagline: row.tagline_fr ?? null,
    equipment: row.equipment ?? [],
    focusArea: row.focus_area ?? null,
    coverFileId: row.cover_file_id ?? null,
    isFeatured: row.is_featured ?? false,
    isPremium: row.is_premium ?? false,
    publishedAt: row.published_at ?? null,
    exerciseCount: exercises.length,
    exerciseNames: exercises
      .map((line) => line.exercise?.name_fr || line.exercise?.name || '')
      .filter(Boolean),
    coverExercises: exercises.flatMap((line) =>
      line.exercise?.name ? [{ name: line.exercise.name, equipment: line.equipment ?? null }] : [],
    ),
  }
}

export function mergeCatalogViews(
  remoteRows: RemoteCatalogRow[],
  manifestFallback: boolean,
): CatalogSessionTemplateView[] {
  if (remoteRows.length > 0) {
    return remoteRows.map(catalogRemoteRowToView)
  }

  if (manifestFallback) {
    return listCatalogSessionTemplateViewsFromManifest()
  }

  return []
}