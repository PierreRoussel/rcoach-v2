import { Capacitor } from '@capacitor/core'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { APP_VERSION } from '@/lib/legal/config'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { applyVoteToStats, type RoadmapStats, type SubmissionDraft } from '@/lib/roadmap/roadmap'
import {
  DELETE_ROADMAP_COMMENT,
  HIDE_ROADMAP_COMMENT,
  INSERT_ROADMAP_COMMENT,
  INSERT_ROADMAP_SUBMISSION,
  describeClientPlatform,
  fetchMyRoadmapVotes,
  fetchRoadmapComments,
  fetchRoadmapStats,
  setRoadmapVote,
  submissionInput,
} from '@/lib/roadmap/roadmap-api'

const STATS_KEY = ['roadmap', 'stats'] as const
const votesKey = (userId: string | undefined) => ['roadmap', 'my-votes', userId] as const
const commentsKey = (slug: string, authed: boolean) => ['roadmap', 'comments', slug, authed] as const

/**
 * Compteurs publics. Une erreur (schéma pas encore déployé, réseau) n'empêche pas
 * d'afficher la roadmap : les cartes viennent du dépôt, les compteurs restent à 0.
 */
export function useRoadmapStats() {
  const { nhost } = useAuth()
  return useQuery({
    queryKey: STATS_KEY,
    queryFn: () => fetchRoadmapStats(nhost),
    staleTime: 60_000,
    retry: 1,
  })
}

export function useMyRoadmapVotes() {
  const { nhost, isAuthenticated, user } = useAuth()
  return useQuery({
    queryKey: votesKey(user?.id),
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: () => fetchMyRoadmapVotes(nhost, user!.id),
    retry: 1,
  })
}

export function useToggleRoadmapVote() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ slug, liked }: { slug: string; liked: boolean }) =>
      setRoadmapVote(nhost, { slug, liked, userId: user!.id }),
    onMutate: async ({ slug, liked }) => {
      await queryClient.cancelQueries({ queryKey: ['roadmap'] })
      const previousStats = queryClient.getQueryData<RoadmapStats>(STATS_KEY)
      const previousVotes = queryClient.getQueryData<Set<string>>(votesKey(user?.id))
      queryClient.setQueryData<RoadmapStats>(STATS_KEY, (stats) => applyVoteToStats(stats ?? {}, slug, liked))
      queryClient.setQueryData<Set<string>>(votesKey(user?.id), (votes) => {
        const next = new Set(votes ?? [])
        if (liked) next.add(slug)
        else next.delete(slug)
        return next
      })
      return { previousStats, previousVotes }
    },
    onError: (_error, _vars, context) => {
      queryClient.setQueryData(STATS_KEY, context?.previousStats)
      queryClient.setQueryData(votesKey(user?.id), context?.previousVotes)
    },
  })
}

export function useRoadmapComments(slug: string | undefined) {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: commentsKey(slug ?? '', isAuthenticated),
    enabled: Boolean(slug),
    queryFn: () => fetchRoadmapComments(nhost, slug!, isAuthenticated),
    retry: 1,
  })
}

function useInvalidateRoadmap(slug: string) {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['roadmap', 'comments', slug] })
    void queryClient.invalidateQueries({ queryKey: STATS_KEY })
  }
}

export function useAddRoadmapComment(slug: string) {
  const { nhost } = useAuth()
  const invalidate = useInvalidateRoadmap(slug)
  return useMutation({
    mutationFn: ({ body, pinned }: { body: string; pinned: boolean }) =>
      graphqlRequest(nhost, INSERT_ROADMAP_COMMENT, { slug, body: body.trim(), pinned }),
    onSuccess: invalidate,
  })
}

export function useRemoveRoadmapComment(slug: string) {
  const { nhost } = useAuth()
  const invalidate = useInvalidateRoadmap(slug)
  return useMutation({
    mutationFn: ({ id, moderate }: { id: string; moderate: boolean }) =>
      graphqlRequest(nhost, moderate ? HIDE_ROADMAP_COMMENT : DELETE_ROADMAP_COMMENT, { id }),
    onSuccess: invalidate,
  })
}

export function useSubmitRoadmapFeedback() {
  const { nhost } = useAuth()
  return useMutation({
    mutationFn: (draft: SubmissionDraft) =>
      graphqlRequest(nhost, INSERT_ROADMAP_SUBMISSION, {
        object: submissionInput(draft, {
          platform: describeClientPlatform(
            typeof navigator === 'undefined' ? undefined : navigator,
            Capacitor.isNativePlatform(),
          ),
          appVersion: APP_VERSION,
        }),
      }),
  })
}
