import type { NhostClient } from '@nhost/nhost-js'

import type { CoachProfileRow } from '@/lib/coach/coach-onboarding'
import {
  COMPLETE_COACH_ONBOARDING,
  GET_MY_COACH_PROFILE,
  UPSERT_COACH_PROFILE,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'

export function coachProfileQueryKey(userId: string | undefined) {
  return ['coach', 'profile', userId] as const
}

export async function fetchMyCoachProfile(
  nhost: NhostClient,
  userId: string,
): Promise<CoachProfileRow | null> {
  const data = await graphqlRequest<{ coach_profiles_by_pk: CoachProfileRow | null }>(
    nhost,
    GET_MY_COACH_PROFILE,
    { userId },
  )
  return data.coach_profiles_by_pk
}

/** Upsert progressif (on_conflict user_id) — `user_id` posé par Hasura. */
export async function upsertMyCoachProfile(
  nhost: NhostClient,
  object: Omit<CoachProfileRow, 'onboarding_completed_at' | 'user_id' | 'updated_at'>,
): Promise<CoachProfileRow> {
  const data = await graphqlRequest<{ insert_coach_profiles_one: CoachProfileRow }>(
    nhost,
    UPSERT_COACH_PROFILE,
    { object },
  )
  return data.insert_coach_profiles_one
}

export async function completeMyCoachOnboarding(
  nhost: NhostClient,
  userId: string,
  at = new Date().toISOString(),
): Promise<CoachProfileRow | null> {
  const data = await graphqlRequest<{ update_coach_profiles_by_pk: CoachProfileRow | null }>(
    nhost,
    COMPLETE_COACH_ONBOARDING,
    { userId, at },
  )
  return data.update_coach_profiles_by_pk
}
