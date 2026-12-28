import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { PROFILE_QUERY_STALE_MS, profileQueryKey } from '@/lib/auth/guard-profile'
import {
  LIST_PUBLIC_EXERCISES,
  type Exercise,
  type ProfileUpdateInput,
} from '@/lib/graphql/operations'
import { fetchMyProfile, updateMyProfile } from '@/lib/graphql/profile-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { rpePreferenceMutation } from '@/lib/profile/rpe-preference'

export function useMyProfile() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: profileQueryKey(userId!),
    enabled: isAuthenticated && Boolean(userId),
    staleTime: PROFILE_QUERY_STALE_MS,
    queryFn: () => fetchMyProfile(nhost, userId!),
  })
}

export function useUpdateProfile() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      profileId,
      changes,
    }: {
      profileId: string
      changes: ProfileUpdateInput
    }) => updateMyProfile(nhost, profileId, changes),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] })
    },
  })
}

/** Active ou masque le suivi du RPE, d'où que vienne le geste (profil, séance, stats). */
export function useSetRpeEnabled() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const { data: profile } = useMyProfile()

  return useMutation(
    rpePreferenceMutation(queryClient, user?.id ?? '', async (enabled) => {
      if (!profile) throw new Error('Profil indisponible.')
      return updateMyProfile(nhost, profile.id, { rpe_enabled: enabled })
    }),
  )
}

export function usePublicExercises() {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['exercises', 'public'],
    enabled: isAuthenticated,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ exercises: Exercise[] }>(
          nhost,
          LIST_PUBLIC_EXERCISES,
        )
        return data.exercises
      } catch (error) {
        if (!isGraphqlMissingFieldError(error, 'equipment_options')) {
          throw error
        }

        const legacyQuery = LIST_PUBLIC_EXERCISES.replace(
          /^\s*equipment_options\r?\n/gm,
          '',
        )
        const data = await graphqlRequest<{ exercises: Exercise[] }>(
          nhost,
          legacyQuery,
        )
        return data.exercises
      }
    },
  })
}
