import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CATALOG_LIST_QUERY_KEY } from '@/hooks/useCatalogSessionTemplates'
import { useMyProfile } from '@/hooks/useProfile'
import {
  findPrivateCatalogExercises,
  toAdminCatalogError,
  type AdminCatalogSaveVariables,
} from '@/lib/catalog/admin-catalog-form'
import {
  ADMIN_DELETE_CATALOG_TEMPLATE,
  ADMIN_SAVE_CATALOG_TEMPLATE,
  GET_TEMPLATE_EXERCISE_VISIBILITY,
  LIST_ADMIN_CATALOG_SESSION_TEMPLATES,
  type AdminCatalogSessionTemplate,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'

const ADMIN_CATALOG_KEY = ['admin', 'catalog-session-templates'] as const

export function useAdminCatalogTemplates(enabled = true) {
  const { nhost, isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()

  return useQuery({
    queryKey: ADMIN_CATALOG_KEY,
    enabled: enabled && isAuthenticated && isAdminProfile(profile),
    queryFn: async () => {
      const data = await graphqlRequest<{
        catalog_session_templates: AdminCatalogSessionTemplate[]
      }>(nhost, LIST_ADMIN_CATALOG_SESSION_TEMPLATES)
      return data.catalog_session_templates
    },
  })
}

function useInvalidateCatalog() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ADMIN_CATALOG_KEY }),
      queryClient.invalidateQueries({ queryKey: CATALOG_LIST_QUERY_KEY }),
    ])
}

/** Crée / met à jour une entrée : le serveur copie le modèle choisi en modèle système. */
export function useSaveCatalogTemplate() {
  const { nhost } = useAuth()
  const invalidate = useInvalidateCatalog()

  return useMutation({
    mutationFn: async (variables: AdminCatalogSaveVariables) => {
      if (variables.sourceTemplateId) {
        const source = await graphqlRequest<{
          workout_templates_by_pk: {
            workout_template_exercises: Parameters<typeof findPrivateCatalogExercises>[0]
          } | null
        }>(nhost, GET_TEMPLATE_EXERCISE_VISIBILITY, { id: variables.sourceTemplateId })

        const lines = source.workout_templates_by_pk?.workout_template_exercises ?? []
        if (lines.length === 0) {
          throw new Error('Le modèle choisi ne contient aucun exercice.')
        }
        const privateNames = findPrivateCatalogExercises(lines)
        if (privateNames.length > 0) {
          throw new Error(
            `Exercices personnels non publiables : ${privateNames.join(', ')}. Remplacez-les par des exercices du catalogue public.`,
          )
        }
      }

      try {
        const data = await graphqlRequest<{
          admin_save_catalog_template: Pick<
            AdminCatalogSessionTemplate,
            'id' | 'slug' | 'title_fr' | 'is_published'
          >
        }>(nhost, ADMIN_SAVE_CATALOG_TEMPLATE, variables)
        return data.admin_save_catalog_template
      } catch (error) {
        throw toAdminCatalogError(error)
      }
    },
    onSuccess: invalidate,
  })
}

export function useDeleteCatalogTemplate() {
  const { nhost } = useAuth()
  const invalidate = useInvalidateCatalog()

  return useMutation({
    mutationFn: async (slug: string) => {
      try {
        const data = await graphqlRequest<{
          admin_delete_catalog_template: { id: string; slug: string } | null
        }>(nhost, ADMIN_DELETE_CATALOG_TEMPLATE, { slug })
        return data.admin_delete_catalog_template
      } catch (error) {
        throw toAdminCatalogError(error)
      }
    },
    onSuccess: invalidate,
  })
}
