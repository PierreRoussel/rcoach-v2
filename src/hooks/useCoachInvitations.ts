import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuth } from '@/lib/nhost/AuthProvider'
import { postNhostFunction } from '@/lib/nhost/function-request'

export type ReceivedCoachInvitation = {
  id: string
  coachName: string
  createdAt: string
}

/** Pending coach invitations addressed to the signed-in athlete's verified email. */
export function useReceivedCoachInvitations() {
  const { nhost, isAuthenticated, user } = useAuth()

  return useQuery({
    queryKey: ['coach-invitations', 'received', user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) return []
      const data = await postNhostFunction<{ invitations: ReceivedCoachInvitation[] }>(
        token,
        'coach-invite-respond',
        { action: 'list' },
      )
      return data.invitations ?? []
    },
  })
}

export function useRespondCoachInvitation() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { clientId: string; action: 'accept' | 'decline' }) => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      return postNhostFunction<{ ok: true; status: string }>(
        token,
        'coach-invite-respond',
        input,
      )
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach-invitations'] })
      await queryClient.invalidateQueries({ queryKey: ['coach'] })
    },
  })
}
