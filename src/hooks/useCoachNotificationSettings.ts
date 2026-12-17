import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  GET_COACH_NOTIFICATION_SETTINGS,
  UPSERT_COACH_NOTIFICATION_SETTINGS,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

const KEY = ['coach', 'notification-settings'] as const

/** P1-12 — emails coach (acceptation / départ d'un client). Défaut : activés. */
export function useCoachNotificationSettings(enabled: boolean) {
  const { nhost, user } = useAuth()
  return useQuery({
    queryKey: [...KEY, user?.id],
    enabled: enabled && Boolean(user?.id),
    queryFn: async () => {
      const data = await graphqlRequest<{
        coach_notification_settings_by_pk: { email_enabled: boolean } | null
      }>(nhost, GET_COACH_NOTIFICATION_SETTINGS, { coachId: user!.id })
      return { emailEnabled: data.coach_notification_settings_by_pk?.email_enabled ?? true }
    },
  })
}

export function useUpdateCoachNotificationSettings() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (emailEnabled: boolean) =>
      graphqlRequest(nhost, UPSERT_COACH_NOTIFICATION_SETTINGS, {
        emailEnabled,
        at: new Date().toISOString(),
      }),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: [...KEY] })
    },
  })
}
