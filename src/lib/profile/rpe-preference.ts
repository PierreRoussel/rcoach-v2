import type { QueryClient, UseMutationOptions } from '@tanstack/react-query'

import { profileQueryKey } from '@/lib/auth/guard-profile'
import type { Profile } from '@/lib/graphql/operations'

type RpePreferenceContext = { previous: boolean | undefined }

/**
 * Affichage immédiat du choix : en salle, le réseau peut manquer. Hors ligne, l'envoi
 * attend le retour du réseau ; en cas de refus, l'ancien réglage revient.
 */
export function rpePreferenceMutation(
  queryClient: QueryClient,
  userId: string,
  save: (enabled: boolean) => Promise<unknown>,
): UseMutationOptions<unknown, Error, boolean, RpePreferenceContext> {
  const queryKey = profileQueryKey(userId)
  const mutationKey = ['profile', 'rpe-preference', userId]

  function show(enabled: boolean) {
    queryClient.setQueryData<Profile | null>(queryKey, (profile) =>
      profile ? { ...profile, rpe_enabled: enabled } : profile,
    )
  }

  return {
    mutationKey,
    // Deux appuis rapprochés partent dans l'ordre.
    scope: { id: mutationKey.join(':') },
    mutationFn: save,
    onMutate: async (enabled) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<Profile | null>(queryKey)?.rpe_enabled
      show(enabled)
      return { previous }
    },
    onError: (_error, _enabled, context) => {
      // Un choix plus récent est déjà affiché : ne pas l'écraser.
      if (context?.previous !== undefined && queryClient.isMutating({ mutationKey }) === 1) {
        show(context.previous)
      }
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey }) === 1) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
  }
}
