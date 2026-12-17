import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CATALOG_LIST_QUERY_KEY } from '@/hooks/useCatalogSessionTemplates'
import { fetchCatalogBrowse } from '@/lib/catalog/fetch-catalog-session-templates'
import {
  ADD_CATALOG_FAVORITE,
  LIST_MY_CATALOG_FAVORITES,
  REMOVE_CATALOG_FAVORITE,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'

export const CATALOG_BROWSE_QUERY_KEY = [...CATALOG_LIST_QUERY_KEY, 'browse'] as const
const FAVORITES_KEY = ['catalog-favorites'] as const

/** Catalogue athlète : catégories, collections et séances publiées. */
export function useCatalogBrowse() {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: CATALOG_BROWSE_QUERY_KEY,
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
    queryFn: () => fetchCatalogBrowse(nhost),
  })
}

export function useCatalogFavorites() {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: FAVORITES_KEY,
    enabled: isAuthenticated,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ catalog_favorites: Array<{ template_slug: string }> }>(
          nhost,
          LIST_MY_CATALOG_FAVORITES,
        )
        return data.catalog_favorites.map((row) => row.template_slug)
      } catch (error) {
        if (isGraphqlMissingFieldError(error, 'catalog_favorites')) {
          return []
        }
        throw error
      }
    },
  })
}

/** Ajoute / retire un favori avec mise à jour optimiste. */
export function useToggleCatalogFavorite() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ slug, favorite }: { slug: string; favorite: boolean }) => {
      await graphqlRequest(nhost, favorite ? ADD_CATALOG_FAVORITE : REMOVE_CATALOG_FAVORITE, { slug })
    },
    onMutate: async ({ slug, favorite }) => {
      await queryClient.cancelQueries({ queryKey: FAVORITES_KEY })
      const previous = queryClient.getQueryData<string[]>(FAVORITES_KEY) ?? []
      queryClient.setQueryData<string[]>(
        FAVORITES_KEY,
        favorite ? [slug, ...previous.filter((value) => value !== slug)] : previous.filter((value) => value !== slug),
      )
      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context) {
        queryClient.setQueryData(FAVORITES_KEY, context.previous)
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: FAVORITES_KEY }),
  })
}
