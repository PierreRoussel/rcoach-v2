import type { CatalogSessionTemplate } from '@/lib/graphql/operations'
import { summarizeTemplateMuscleGroups } from '@/lib/catalog/session-template-muscle-summary'
import type { ManifestCatalogSessionTemplate } from '@/lib/catalog/session-template-types'
import {
  getManifestCatalogSessionTemplate,
  listManifestCatalogSessionTemplates,
} from '@/lib/catalog/session-templates-manifest'

export type CatalogSessionTemplateView = {
  slug: string
  title: string
  description: string
  level: string
  durationMinutes: number | null
  goalTags: string[]
  muscleSummary: string
  source: 'remote' | 'manifest'
}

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

type RemoteCatalogRow = CatalogSessionTemplate & {
  source_workout_template?: {
    workout_template_exercises?: Array<{
      exercise?: { muscle_group?: string | null } | null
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