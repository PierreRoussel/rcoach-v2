import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { CoachProfileRow } from '@/lib/coach/coach-onboarding'
import {
  coachProfileQueryKey,
  fetchMyCoachProfile,
  upsertMyCoachProfile,
} from '@/lib/coach/coach-profile-request'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Profil pro du coach connecté (`null` = pas encore de ligne). */
export function useMyCoachProfile(enabled = true) {
  const { nhost, isAuthenticated, user } = useAuth()
  return useQuery({
    queryKey: coachProfileQueryKey(user?.id),
    enabled: enabled && isAuthenticated && Boolean(user?.id),
    queryFn: () => fetchMyCoachProfile(nhost, user!.id),
  })
}

export function useUpsertCoachProfile() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (object: Parameters<typeof upsertMyCoachProfile>[1]) =>
      upsertMyCoachProfile(nhost, object),
    onSuccess: (row: CoachProfileRow) => {
      queryClient.setQueryData(coachProfileQueryKey(user?.id), row)
    },
  })
}
