import type { NhostClient } from '@nhost/nhost-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  CATALOG_NOT_DEPLOYED_MESSAGE,
  toCatalogImportError,
} from '@/lib/catalog/catalog-import-errors'
import {
  fetchCatalogSessionTemplateDetailBySlug,
  fetchPublishedCatalogSessionTemplates,
} from '@/lib/catalog/fetch-catalog-session-templates'
import { getCatalogSessionTemplateViewFromManifest } from '@/lib/catalog/session-templates'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  setWorkoutTemplateScope,
  templateToDraft,
} from '@/hooks/useWorkoutTemplates'
import {
  DELETE_WORKOUT_TEMPLATE,
  GET_CATALOG_SESSION_TEMPLATE_BY_SLUG,
  IMPORT_CATALOG_SESSION_TEMPLATE,
  type CatalogSessionTemplateDetail,
  type WorkoutTemplate,
  type WorkoutTemplateScope,
} from '@/lib/graphql/operations'
import { insertTemplateExercises } from '@/lib/workout/insert-template-exercises'
import { insertWorkoutTemplateWithFallbacks } from '@/lib/workout/insert-workout-template'
import { toTemplateDeployError } from '@/lib/graphql/schema-errors'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'

export const CATALOG_LIST_QUERY_KEY = ['catalog-session-templates'] as const
const catalogListKey = CATALOG_LIST_QUERY_KEY

export function useCatalogSessionTemplates() {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: catalogListKey,
    enabled: isAuthenticated,
    queryFn: () => fetchPublishedCatalogSessionTemplates(nhost),
  })
}

/** Détail d'un modèle publié (modèle source + exercices + séries), `null` si non déployé. */
export function useCatalogSessionTemplateDetail(slug: string | null) {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: [...catalogListKey, 'detail', slug] as const,
    enabled: isAuthenticated && Boolean(slug),
    queryFn: () => fetchCatalogSessionTemplateDetailBySlug(slug!, nhost),
  })
}

async function importCatalogTemplateClientCopy(
  nhost: NhostClient,
  slug: string,
): Promise<WorkoutTemplate> {
  const detail = await graphqlRequest<{
    catalog_session_templates: CatalogSessionTemplateDetail[]
  }>(nhost, GET_CATALOG_SESSION_TEMPLATE_BY_SLUG, { slug })

  const row = detail.catalog_session_templates[0]
  const source = row?.source_workout_template

  if (!source) {
    const manifest = getCatalogSessionTemplateViewFromManifest(slug)
    if (manifest) {
      throw new Error(CATALOG_NOT_DEPLOYED_MESSAGE)
    }
    throw new Error('Modèle officiel introuvable.')
  }

  const draft = templateToDraft(source)
  const defaultRestSeconds = source.default_rest_seconds ?? DEFAULT_GLOBAL_REST_SECONDS

  if (draft.exercises.length === 0) {
    throw new Error('Ce modèle ne contient aucun exercice à importer.')
  }

  const created = await insertWorkoutTemplateWithFallbacks(nhost, {
    name: row.title_fr,
    defaultRestSeconds,
    sessionMode: draft.sessionMode,
    emomIntervalSeconds: draft.emomIntervalSeconds,
    emomTotalMinutes: draft.emomTotalMinutes,
  })

  try {
    await insertTemplateExercises(nhost, created.id, draft.exercises, defaultRestSeconds)
  } catch (error) {
    await graphqlRequest(nhost, DELETE_WORKOUT_TEMPLATE, { id: created.id }).catch(() => undefined)
    throw toTemplateDeployError(error)
  }

  return created
}

async function importCatalogTemplate(
  nhost: NhostClient,
  slug: string,
): Promise<WorkoutTemplate> {
  try {
    const data = await graphqlRequest<{
      import_catalog_template: WorkoutTemplate
    }>(nhost, IMPORT_CATALOG_SESSION_TEMPLATE, { slug })

    if (!data.import_catalog_template?.id) {
      throw new Error("Impossible d'ajouter le modèle.")
    }

    return data.import_catalog_template
  } catch (error) {
    if (!isGraphqlMissingFieldError(error, 'import_catalog_template')) {
      throw toCatalogImportError(error)
    }

    try {
      return await importCatalogTemplateClientCopy(nhost, slug)
    } catch (fallbackError) {
      throw toCatalogImportError(fallbackError)
    }
  }
}

/**
 * Copie un modèle du catalogue RCoach dans les modèles de l'utilisateur.
 * `scope: 'coach'` le range dans la bibliothèque coach (pas dans les séances perso).
 */
export function useImportCatalogSessionTemplate() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: string | { slug: string; scope?: WorkoutTemplateScope }) => {
      const { slug, scope = 'personal' } =
        typeof input === 'string' ? { slug: input } : input
      const created = await importCatalogTemplate(nhost, slug)
      if (scope !== 'personal') {
        await setWorkoutTemplateScope(nhost, created.id, scope)
      }
      return created
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['workout-templates'] })
    },
  })
}
