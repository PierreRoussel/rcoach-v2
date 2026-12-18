import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  DELETE_COACH_POST,
  DELETE_FEED_POST,
  GET_MY_FEED_POST_FOR_WORKOUT,
  INSERT_COACH_POST,
  INSERT_FEED_POST,
  LIST_COACH_POSTS,
  LIST_FEED_POSTS,
  type CoachPost,
  type FeedPost,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  isValidCoachPostBody,
  normalizeCoachPostBody,
  normalizeFeedCaption,
  resolveFeedPostFormat,
  type FeedPostFormat,
  type FeedPostSnapshot,
} from '@/lib/social/feed-post'
import {
  FEED_QUERY_KEY,
  feedRefreshPredicateAfterPublish,
  myFeedPostQueryKey,
} from '@/lib/social/feed-query-keys'
import {
  deleteFeedPhoto,
  fetchFeedPhotoObjectUrl,
  uploadFeedPhoto,
} from '@/lib/storage/upload-feed-photo'

const FEED_PAGE_SIZE = 30
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Backend pas encore déployé (migration feed_posts) : le fil reste simplement vide. */
export function isFeedSchemaMissing(error: unknown): boolean {
  return (
    isGraphqlMissingFieldError(error, 'feed_posts') ||
    isGraphqlMissingFieldError(error, 'insert_feed_posts_one') ||
    isGraphqlMissingFieldError(error, 'feed_posts_insert_input')
  )
}

/** Publications visibles : les miennes et celles de mes amis acceptés (filtré par Hasura). */
export function useFeedPosts() {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: FEED_QUERY_KEY,
    enabled: isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ feed_posts: FeedPost[] }>(nhost, LIST_FEED_POSTS, {
          limit: FEED_PAGE_SIZE,
        })
        return data.feed_posts
      } catch (error) {
        if (isFeedSchemaMissing(error)) {
          return []
        }
        throw error
      }
    },
  })
}

/** Identifiant de ma publication pour cette séance (null si non publiée ou séance locale). */
export function useMyFeedPostId(workoutId: string | null | undefined, enabled = true) {
  const { nhost, isAuthenticated } = useAuth()
  const isServerWorkout = Boolean(workoutId && UUID_PATTERN.test(workoutId))

  return useQuery({
    queryKey: myFeedPostQueryKey(workoutId),
    enabled: isAuthenticated && enabled && isServerWorkout,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ feed_posts: Array<{ id: string }> }>(
          nhost,
          GET_MY_FEED_POST_FOR_WORKOUT,
          { workoutId },
        )
        return data.feed_posts[0]?.id ?? null
      } catch (error) {
        if (isFeedSchemaMissing(error)) {
          return null
        }
        throw error
      }
    },
  })
}

export type PublishFeedPostInput = {
  workoutId: string
  format: FeedPostFormat
  caption: string
  snapshot: FeedPostSnapshot
  photo?: Blob | null
}

export function usePublishFeedPost() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: PublishFeedPostInput) => {
      if (!user?.id) {
        throw new Error('Connectez-vous pour publier.')
      }

      const format = resolveFeedPostFormat(input.format, Boolean(input.photo))
      const photoFileId =
        format === 'photo' && input.photo
          ? await uploadFeedPhoto(nhost, user.id, input.workoutId, input.photo)
          : null

      try {
        const data = await graphqlRequest<{ insert_feed_posts_one: { id: string } | null }>(
          nhost,
          INSERT_FEED_POST,
          {
            object: {
              workout_id: input.workoutId,
              format,
              caption: normalizeFeedCaption(input.caption),
              photo_file_id: photoFileId,
              snapshot: input.snapshot,
            },
          },
        )
        return data.insert_feed_posts_one?.id ?? null
      } catch (error) {
        if (photoFileId) {
          await deleteFeedPhoto(nhost, photoFileId)
        }
        if (isFeedSchemaMissing(error)) {
          throw new Error('Le fil arrive bientôt : publication indisponible pour le moment.', {
            cause: error,
          })
        }
        if (error instanceof Error && error.message.includes('feed_posts_workout_key')) {
          throw new Error('Cette séance est déjà dans votre fil.', { cause: error })
        }
        throw error
      }
    },
    onSuccess: (postId, input) => {
      // État « publiée » immédiat sur le récap, sans attendre le rechargement.
      // L'identifiant vient de la réponse d'insertion : pas de relecture de cette clé, qui
      // pourrait revenir vide (réplication, cache) et réactiver le bouton « Publier ».
      if (!postId) {
        return queryClient.invalidateQueries({ queryKey: FEED_QUERY_KEY })
      }
      queryClient.setQueryData(myFeedPostQueryKey(input.workoutId), postId)
      return queryClient.invalidateQueries({
        queryKey: FEED_QUERY_KEY,
        predicate: feedRefreshPredicateAfterPublish(input.workoutId),
      })
    },
  })
}

export function useDeleteFeedPost() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (postId: string) => {
      const data = await graphqlRequest<{
        delete_feed_posts_by_pk: { id: string; photo_file_id: string | null } | null
      }>(nhost, DELETE_FEED_POST, { id: postId })
      const photoFileId = data.delete_feed_posts_by_pk?.photo_file_id
      if (photoFileId) {
        await deleteFeedPhoto(nhost, photoFileId)
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: FEED_QUERY_KEY }),
  })
}

// ---- Messages coach ----

const COACH_POSTS_QUERY_KEY = ['coach-posts']

/** Backend pas encore déployé (migration coach_posts). */
export function isCoachPostsSchemaMissing(error: unknown): boolean {
  return (
    isGraphqlMissingFieldError(error, 'coach_posts') ||
    isGraphqlMissingFieldError(error, 'insert_coach_posts_one')
  )
}

/** Messages visibles : ceux de mon coach actif, et les miens si je suis coach. */
export function useCoachPosts() {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: COACH_POSTS_QUERY_KEY,
    enabled: isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ coach_posts: CoachPost[] }>(nhost, LIST_COACH_POSTS, {
          limit: FEED_PAGE_SIZE,
        })
        return data.coach_posts
      } catch (error) {
        if (isCoachPostsSchemaMissing(error)) {
          return []
        }
        throw error
      }
    },
  })
}

export function usePublishCoachPost() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (body: string) => {
      if (!isValidCoachPostBody(body)) {
        throw new Error('Écrivez un message avant de publier.')
      }
      try {
        await graphqlRequest(nhost, INSERT_COACH_POST, { body: normalizeCoachPostBody(body) })
      } catch (error) {
        if (isCoachPostsSchemaMissing(error)) {
          throw new Error('Les messages arrivent bientôt : publication indisponible pour le moment.', {
            cause: error,
          })
        }
        throw error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: COACH_POSTS_QUERY_KEY }),
  })
}

export function useDeleteCoachPost() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (postId: string) => graphqlRequest(nhost, DELETE_COACH_POST, { id: postId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: COACH_POSTS_QUERY_KEY }),
  })
}

/**
 * URL affichable d'une photo du fil, téléchargée avec la session (photos réservées
 * à l'auteur et à ses amis, audit sécurité H4). `null` pendant le chargement ou en erreur.
 */
export function useFeedPhotoUrl(fileId: string | null | undefined): string | null {
  const { nhost, isAuthenticated } = useAuth()
  const query = useQuery({
    queryKey: ['feed-photo', fileId],
    enabled: isAuthenticated && Boolean(fileId),
    queryFn: () => fetchFeedPhotoObjectUrl(nhost, fileId!),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  })
  return query.data ?? null
}
