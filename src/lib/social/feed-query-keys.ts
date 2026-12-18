import type { Query } from '@tanstack/react-query'

export const FEED_QUERY_KEY = ['feed-posts'] as const

/** Clé de « ma publication pour cette séance » (récap de fin de séance, historique). */
export function myFeedPostQueryKey(workoutId: string | null | undefined) {
  return [...FEED_QUERY_KEY, 'workout', workoutId] as const
}

/**
 * Après publication : recharger le fil, sauf la clé de la séance publiée, déjà renseignée
 * avec l'identifiant renvoyé par l'insertion. Une relecture vide la réactiverait à tort.
 */
export function feedRefreshPredicateAfterPublish(workoutId: string) {
  const ownKey = JSON.stringify(myFeedPostQueryKey(workoutId))
  return (query: Pick<Query, 'queryKey'>) => JSON.stringify(query.queryKey) !== ownKey
}
