import type { NhostClient } from '@nhost/nhost-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  GET_MY_HEART_RATE_SETTINGS,
  UPDATE_MY_HEART_RATE_SETTINGS,
  type HeartRateSettings,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { resolveMaxHeartRate } from '@/lib/workout/recap-metrics'

export const HEART_RATE_SETTINGS_NOT_DEPLOYED_MESSAGE =
  'La FC max nécessite le déploiement Nhost (migration profile_heart_rate_settings).'

export function heartRateSettingsQueryKey(userId: string) {
  return ['profile', 'me', userId, 'heart-rate-settings'] as const
}

function isHeartRateSettingsSchemaError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return (
    message.includes('birth_year') ||
    message.includes('max_heart_rate_override') ||
    message.includes('profile_heart_rate_settings')
  )
}

/** Lecture tolérante : schéma non migré → null (repli 190 bpm). */
export async function fetchMyHeartRateSettings(
  nhost: NhostClient,
  userId: string,
): Promise<HeartRateSettings | null> {
  try {
    const data = await graphqlRequest<{
      profile_heart_rate_settings: Array<HeartRateSettings & { id: string }>
    }>(nhost, GET_MY_HEART_RATE_SETTINGS, { userId })
    const row = data.profile_heart_rate_settings[0] ?? null
    return row
      ? { birth_year: row.birth_year, max_heart_rate_override: row.max_heart_rate_override }
      : null
  } catch {
    return null
  }
}

export async function updateMyHeartRateSettings(
  nhost: NhostClient,
  userId: string,
  changes: HeartRateSettings,
): Promise<HeartRateSettings | null> {
  try {
    const data = await graphqlRequest<{
      update_profile_heart_rate_settings: {
        returning: Array<HeartRateSettings & { id: string }>
      } | null
    }>(nhost, UPDATE_MY_HEART_RATE_SETTINGS, { id: userId, changes })
    const row = data.update_profile_heart_rate_settings?.returning[0] ?? null
    return row
      ? { birth_year: row.birth_year, max_heart_rate_override: row.max_heart_rate_override }
      : null
  } catch (error) {
    if (isHeartRateSettingsSchemaError(error)) {
      throw new Error(HEART_RATE_SETTINGS_NOT_DEPLOYED_MESSAGE, { cause: error })
    }
    throw error
  }
}

export function useHeartRateSettings() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: heartRateSettingsQueryKey(userId ?? ''),
    enabled: isAuthenticated && Boolean(userId),
    staleTime: 5 * 60_000,
    queryFn: () => fetchMyHeartRateSettings(nhost, userId!),
  })
}

export function useUpdateHeartRateSettings() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (changes: HeartRateSettings) =>
      updateMyHeartRateSettings(nhost, user!.id, changes),
    onSuccess: (settings) => {
      if (user?.id) {
        queryClient.setQueryData(heartRateSettingsQueryKey(user.id), settings)
      }
    },
  })
}

/** FC max résolue pour les zones (manuelle > 220 − âge > 190). */
export function useMaxHeartRate() {
  const { data } = useHeartRateSettings()
  return resolveMaxHeartRate({
    manualMaxHeartRate: data?.max_heart_rate_override,
    birthYear: data?.birth_year,
  }).maxHeartRate
}
