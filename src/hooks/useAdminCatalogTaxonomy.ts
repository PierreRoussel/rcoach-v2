import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CATALOG_LIST_QUERY_KEY } from '@/hooks/useCatalogSessionTemplates'
import { useMyProfile } from '@/hooks/useProfile'
import type { CollectionSaveVariables } from '@/lib/catalog/admin-catalog-taxonomy-form'
import {
  ADMIN_DELETE_CATALOG_CATEGORY,
  ADMIN_DELETE_CATALOG_COLLECTION,
  ADMIN_UPDATE_CATALOG_TEMPLATE_PRESENTATION,
  ADMIN_UPSERT_CATALOG_CATEGORY,
  ADMIN_UPSERT_CATALOG_COLLECTION,
  LIST_ADMIN_CATALOG_TAXONOMY,
  LIST_ADMIN_CATALOG_TEMPLATE_PRESENTATION,
  type CatalogCategoryRow,
  type CatalogCollectionRow,
  type CatalogSessionTemplateV2Fields,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { getGraphqlErrorMessage, isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'

const TAXONOMY_KEY = ['admin', 'catalog-taxonomy'] as const
const PRESENTATION_KEY = ['admin', 'catalog-presentation'] as const

export const CATALOG_V2_NOT_DEPLOYED =
  'Catégories et collections indisponibles : la migration « catalog_categories_collections » n’est pas encore déployée.'

function toAdminTaxonomyError(error: unknown): Error {
  const message = getGraphqlErrorMessage(error)
  if (message.includes('Uniqueness violation') || message.includes('duplicate key')) {
    return new Error('Cet identifiant existe déjà.')
  }
  if (message.includes('Foreign key violation')) {
    return new Error('Référence invalide (séance ou catégorie introuvable).')
  }
  return error instanceof Error ? error : new Error(message)
}

export type AdminCatalogPresentation = CatalogSessionTemplateV2Fields & { slug: string }

export function useAdminCatalogTaxonomy() {
  const { nhost, isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()

  return useQuery({
    queryKey: TAXONOMY_KEY,
    enabled: isAuthenticated && isAdminProfile(profile),
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{
          catalog_categories: CatalogCategoryRow[]
          catalog_collections: CatalogCollectionRow[]
        }>(nhost, LIST_ADMIN_CATALOG_TAXONOMY)
        return { categories: data.catalog_categories, collections: data.catalog_collections, deployed: true }
      } catch (error) {
        if (isGraphqlMissingFieldError(error, 'catalog_categories')) {
          return { categories: [], collections: [], deployed: false }
        }
        throw error
      }
    },
  })
}

/** Présentation (catégorie, visuel, facettes) des séances, indexée par slug. */
export function useAdminCatalogPresentation() {
  const { nhost, isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()

  return useQuery({
    queryKey: PRESENTATION_KEY,
    enabled: isAuthenticated && isAdminProfile(profile),
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ catalog_session_templates: AdminCatalogPresentation[] }>(
          nhost,
          LIST_ADMIN_CATALOG_TEMPLATE_PRESENTATION,
        )
        return new Map(data.catalog_session_templates.map((row) => [row.slug, row]))
      } catch (error) {
        if (isGraphqlMissingFieldError(error, 'category_slug')) {
          return new Map<string, AdminCatalogPresentation>()
        }
        throw error
      }
    },
  })
}

function useInvalidate() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: TAXONOMY_KEY }),
      queryClient.invalidateQueries({ queryKey: PRESENTATION_KEY }),
      queryClient.invalidateQueries({ queryKey: CATALOG_LIST_QUERY_KEY }),
    ])
}

function useAdminMutation<TVariables>(run: (variables: TVariables) => Promise<unknown>) {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (variables: TVariables) => {
      try {
        return await run(variables)
      } catch (error) {
        throw toAdminTaxonomyError(error)
      }
    },
    onSuccess: invalidate,
  })
}

export function useSaveCatalogCategory() {
  const { nhost } = useAuth()
  return useAdminMutation((object: CatalogCategoryRow) =>
    graphqlRequest(nhost, ADMIN_UPSERT_CATALOG_CATEGORY, { object }),
  )
}

export function useDeleteCatalogCategory() {
  const { nhost } = useAuth()
  return useAdminMutation((slug: string) => graphqlRequest(nhost, ADMIN_DELETE_CATALOG_CATEGORY, { slug }))
}

export function useSaveCatalogCollection() {
  const { nhost } = useAuth()
  return useAdminMutation((variables: CollectionSaveVariables) =>
    graphqlRequest(nhost, ADMIN_UPSERT_CATALOG_COLLECTION, variables),
  )
}

export function useDeleteCatalogCollection() {
  const { nhost } = useAuth()
  return useAdminMutation((slug: string) => graphqlRequest(nhost, ADMIN_DELETE_CATALOG_COLLECTION, { slug }))
}

export function useSaveCatalogTemplatePresentation() {
  const { nhost } = useAuth()
  return useAdminMutation(
    ({ slug, set }: { slug: string; set: Omit<CatalogSessionTemplateV2Fields, 'published_at'> }) =>
      graphqlRequest(nhost, ADMIN_UPDATE_CATALOG_TEMPLATE_PRESENTATION, { slug, set }),
  )
}
