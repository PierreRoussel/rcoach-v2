import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { muscleGroupFromSlug } from '@/lib/seo/muscle-group-slugs'
import {
  PUBLIC_CATALOG_PAGE_SIZE,
  fetchAllPublicExerciseCatalog,
  fetchPublicExerciseCatalogRows,
  withPublicCatalogSlugs,
  type PublicExerciseCatalogItem,
} from '@/lib/seo/public-exercise-catalog'

const STALE_TIME_MS = 10 * 60_000

/** Page suivante tant que la dernière était pleine. */
export function nextCatalogOffset(
  lastPage: readonly unknown[],
  pages: ReadonlyArray<readonly unknown[]>,
  pageSize = PUBLIC_CATALOG_PAGE_SIZE,
): number | undefined {
  return lastPage.length < pageSize
    ? undefined
    : pages.reduce((total, page) => total + page.length, 0)
}

/**
 * Données du hub `/exercices` : « Tous les groupes » part de la première page
 * (loader) et charge les suivantes à la demande ; un groupe sélectionné charge
 * toutes ses fiches (comme sa page `/exercices/<groupe>`).
 */
export function usePublicExerciseCatalogHub(
  firstPage: PublicExerciseCatalogItem[],
  selectedGroupSlug: string | null,
) {
  const muscleGroup = selectedGroupSlug ? muscleGroupFromSlug(selectedGroupSlug) : null

  const pages = useInfiniteQuery({
    queryKey: ['public-exercise-catalog', 'pages'],
    queryFn: ({ pageParam }) =>
      fetchPublicExerciseCatalogRows({ limit: PUBLIC_CATALOG_PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => nextCatalogOffset(lastPage, allPages),
    initialData: { pages: [firstPage], pageParams: [0] },
    staleTime: STALE_TIME_MS,
  })

  const group = useQuery({
    queryKey: ['public-exercise-catalog', 'group', muscleGroup],
    queryFn: () => fetchAllPublicExerciseCatalog({ muscleGroup }),
    enabled: muscleGroup != null,
    staleTime: STALE_TIME_MS,
  })

  const loaded = useMemo(
    () => withPublicCatalogSlugs(pages.data.pages.flat()),
    [pages.data.pages],
  )

  const groupExercises = muscleGroup ? (group.data ?? null) : null

  return {
    exercises: groupExercises ?? loaded,
    /** Nombre total de fiches du groupe sélectionné, une fois chargé. */
    groupTotal: groupExercises?.length ?? null,
    groupLoading: muscleGroup != null && group.isPending,
    hasMore: muscleGroup == null && pages.hasNextPage,
    loadingMore: pages.isFetchingNextPage,
    loadMore: () => void pages.fetchNextPage(),
  }
}
