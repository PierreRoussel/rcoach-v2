import {
  CATALOG_LEVEL_LABELS,
  formatCatalogGoalTags,
} from '@/lib/catalog/session-template-labels'
import {
  fetchCatalogTemplateForPublicSeo,
  fetchPublishedCatalogSessionTemplates,
} from '@/lib/catalog/fetch-catalog-session-templates'
import type { CatalogSessionTemplateDetail } from '@/lib/graphql/operations'
import { summarizeTemplateMuscleGroups } from '@/lib/catalog/session-template-muscle-summary'
import {
  getManifestCatalogSessionTemplate,
  listManifestCatalogSessionTemplates,
} from '@/lib/catalog/session-templates-manifest'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import type { ManifestCatalogSessionTemplate } from '@/lib/catalog/session-template-types'

export type CatalogSeoExerciseLine = {
  name: string
  muscleGroupLabel: string
}

export type CatalogSeoPageModel = {
  slug: string
  title: string
  metaDescription: string
  levelLabel: string
  durationMinutes: number | null
  goalLabel: string
  muscleSummary: string
  exercises: CatalogSeoExerciseLine[]
}

function manifestExercises(entry: ManifestCatalogSessionTemplate): CatalogSeoExerciseLine[] {
  return entry.exercises.map((line) => ({
    name: line.name_fr,
    muscleGroupLabel: line.muscle_group,
  }))
}

function buildModelFromManifest(entry: ManifestCatalogSessionTemplate): CatalogSeoPageModel {
  return {
    slug: entry.slug,
    title: entry.title_fr,
    metaDescription: entry.description_fr,
    levelLabel: CATALOG_LEVEL_LABELS[entry.level],
    durationMinutes: entry.duration_minutes,
    goalLabel: formatCatalogGoalTags(entry.goal_tags),
    muscleSummary: summarizeTemplateMuscleGroups(entry.exercises),
    exercises: manifestExercises(entry),
  }
}

export async function listCatalogSeoIndexItems(): Promise<CatalogSeoPageModel[]> {
  const manifestItems = listManifestCatalogSessionTemplates().map(buildModelFromManifest)
  const remoteList = await fetchPublishedCatalogSessionTemplates()

  if (remoteList.every((entry) => entry.source === 'manifest')) {
    return manifestItems
  }

  const pages: CatalogSeoPageModel[] = []
  for (const view of remoteList) {
    const page = await resolveCatalogSeoPage(view.slug)
    if (page) {
      pages.push(page)
    }
  }

  return pages.length > 0 ? pages : manifestItems
}

export async function resolveCatalogSeoPage(slug: string): Promise<CatalogSeoPageModel | null> {
  const manifest = getManifestCatalogSessionTemplate(slug)
  const remote = await fetchCatalogTemplateForPublicSeo(slug)

  if (remote) {
    const detail = remote as CatalogSessionTemplateDetail
    const exercises =
      detail.source_workout_template?.workout_template_exercises?.map((line) => {
        const group = normalizeMuscleGroup(line.exercise?.muscle_group)
        return {
          name: line.exercise?.name_fr ?? line.exercise?.name ?? 'Exercice',
          muscleGroupLabel: MUSCLE_GROUP_LABELS[group],
        }
      }) ?? []

    return {
      slug: remote.slug,
      title: remote.title_fr,
      metaDescription: remote.description_fr ?? '',
      levelLabel:
        CATALOG_LEVEL_LABELS[remote.level as keyof typeof CATALOG_LEVEL_LABELS] ?? remote.level,
      durationMinutes: remote.duration_minutes,
      goalLabel: formatCatalogGoalTags(remote.goal_tags ?? []),
      muscleSummary: summarizeTemplateMuscleGroups(
        detail.source_workout_template?.workout_template_exercises ?? [],
      ),
      exercises,
    }
  }

  return manifest ? buildModelFromManifest(manifest) : null
}