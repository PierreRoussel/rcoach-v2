import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { HeldIdentity } from '@/lib/coach/client-identity'
import { COACH_RELATION_QUERY_KEYS } from '@/lib/coach/relation-query-keys'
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

export type MyCoach = {
  id: string
  coachName: string
  /** Structure du coach (profil pro), si renseignée. */
  businessName?: string | null
  avatarUrl: string | null
  since: string
  /** Identité que le coach détient sur l'athlète (accès RGPD, lecture seule). */
  identity?: HeldIdentity
  /** Opt-in athlète : données de santé visibles par ce coach (désactivé par défaut). */
  sharing?: CoachDataSharing
  /** Le coach a demandé le partage ; effacé dès que l'athlète répond. */
  sharingRequestedAt?: string | null
}

export type CoachDataSharing = {
  bodyMetrics: boolean
  nutrition: boolean
}

/** Coaches the signed-in athlete is actively linked to. */
export function useMyCoaches() {
  const { nhost, isAuthenticated, user } = useAuth()

  return useQuery({
    queryKey: ['coach-invitations', 'my-coaches', user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) return []
      const data = await postNhostFunction<{ coaches: MyCoach[] }>(
        token,
        'coach-invite-respond',
        { action: 'coaches' },
      )
      return data.coaches ?? []
    },
  })
}

export function useRespondCoachInvitation() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { clientId: string; action: 'accept' | 'decline' | 'leave' }) => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      return postNhostFunction<{ ok: true; status: string }>(
        token,
        'coach-invite-respond',
        input,
      )
    },
    onSettled: async () => {
      await Promise.all(
        COACH_RELATION_QUERY_KEYS.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey: [...queryKey] }),
        ),
      )
    },
  })
}

/** Opt-in athlète (adr-coach-data-sharing-opt-in) : active ou coupe un partage pour un coach. */
export function useUpdateCoachSharing() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const myCoachesKey = ['coach-invitations', 'my-coaches', user?.id]

  return useMutation({
    mutationFn: async (input: { clientId: string; sharing: Partial<CoachDataSharing> }) => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      return postNhostFunction<{ ok: true; sharing: CoachDataSharing }>(token, 'coach-invite-respond', {
        action: 'sharing',
        ...input,
      })
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: myCoachesKey })
      const previous = queryClient.getQueryData<MyCoach[]>(myCoachesKey)
      queryClient.setQueryData<MyCoach[]>(myCoachesKey, (coaches) =>
        coaches?.map((coach) =>
          coach.id === input.clientId
            ? {
                ...coach,
                sharing: {
                  bodyMetrics: coach.sharing?.bodyMetrics ?? false,
                  nutrition: coach.sharing?.nutrition ?? false,
                  ...input.sharing,
                },
                sharingRequestedAt: null,
              }
            : coach,
        ),
      )
      return { previous }
    },
    onError: (_error, _input, context) => {
      queryClient.setQueryData(myCoachesKey, context?.previous)
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: myCoachesKey })
    },
  })
}

/** L'athlète répond « Pas maintenant » à une demande de partage de son coach (rien n'est partagé). */
export function useDismissCoachSharingRequest() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const myCoachesKey = ['coach-invitations', 'my-coaches', user?.id]

  return useMutation({
    mutationFn: async (clientId: string) => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      return postNhostFunction<{ ok: true }>(token, 'coach-invite-respond', {
        action: 'dismiss-sharing-request',
        clientId,
      })
    },
    onSuccess: (_data, clientId) => {
      queryClient.setQueryData<MyCoach[]>(myCoachesKey, (coaches) =>
        coaches?.map((coach) => (coach.id === clientId ? { ...coach, sharingRequestedAt: null } : coach)),
      )
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: myCoachesKey })
    },
  })
}

/** P2-02 — l'athlète saisit le code transmis par son coach (autre adresse email). */
export function useClaimCoachInvite() {
  const { nhost } = useAuth()

  return useMutation({
    mutationFn: async (code: string) => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      return postNhostFunction<{ ok: true; status: 'claimed'; coachName: string }>(
        token,
        'coach-invite-respond',
        { action: 'claim', code },
      )
    },
  })
}

/** P2-02 — le coach confirme ou refuse le compte qui a saisi le code. */
export function useResolveCoachInviteClaim() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { clientId: string; action: 'confirm-claim' | 'reject-claim' }) => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      return postNhostFunction<{ ok: true; status: string }>(token, 'coach-invite-respond', input)
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'clients'] })
    },
  })
}
