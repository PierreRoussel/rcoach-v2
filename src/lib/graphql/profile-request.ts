import type { NhostClient } from '@nhost/nhost-js'

import {
  readGoalCoachingRemindersDisabled,
  setGoalCoachingRemindersDisabled,
} from '@/lib/goals/goal-coaching-storage'
import {
  GET_MY_PROFILE,
  GET_MY_PROFILE_GOAL_COACHING_LEGACY,
  GET_MY_PROFILE_LEGACY,
  GET_MY_PROFILE_ONBOARDING_LEGACY,
  UPDATE_MY_PROFILE,
  UPDATE_MY_PROFILE_GOAL_COACHING_LEGACY,
  UPDATE_MY_PROFILE_LEGACY,
  UPDATE_MY_PROFILE_ONBOARDING_LEGACY,
  type Profile,
  type ProfileUpdateInput,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { DEFAULT_EXERCISE_LOCALE } from '@/lib/workout/exercise-locale'

function isExerciseLocaleSchemaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return message.includes('exercise_locale')
}

function isOnboardingCompletedAtSchemaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return message.includes('onboarding_completed_at')
}

function isGoalCoachingRemindersSchemaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return message.includes('goal_coaching_reminders_enabled')
}

function withDefaultExerciseLocale(
  profile: Omit<Profile, 'exercise_locale'> & { exercise_locale?: Profile['exercise_locale'] },
): Profile {
  return {
    ...profile,
    exercise_locale: profile.exercise_locale ?? DEFAULT_EXERCISE_LOCALE,
  }
}

function withOnboardingFallback(
  profile: Omit<Profile, 'onboarding_completed_at'> & {
    onboarding_completed_at?: Profile['onboarding_completed_at']
  },
  assumeCompleted: boolean,
): Profile {
  return {
    ...profile,
    onboarding_completed_at:
      profile.onboarding_completed_at ??
      (assumeCompleted ? new Date(0).toISOString() : null),
  }
}

function withGoalCoachingFallback(
  profile: Omit<Profile, 'goal_coaching_reminders_enabled'> & {
    goal_coaching_reminders_enabled?: Profile['goal_coaching_reminders_enabled']
  },
): Profile {
  return {
    ...profile,
    goal_coaching_reminders_enabled:
      profile.goal_coaching_reminders_enabled ?? !readGoalCoachingRemindersDisabled(),
  }
}

async function fetchMyProfileWithoutGoalCoachingField(
  nhost: NhostClient,
  userId: string,
): Promise<Profile | null> {
  const data = await graphqlRequest<{
    profiles: Array<Omit<Profile, 'goal_coaching_reminders_enabled'>>
  }>(nhost, GET_MY_PROFILE_GOAL_COACHING_LEGACY, { userId })
  const profile = data.profiles[0]
  return profile
    ? withGoalCoachingFallback(withDefaultExerciseLocale(profile))
    : null
}

export async function fetchMyProfile(
  nhost: NhostClient,
  userId: string,
): Promise<Profile | null> {
  try {
    const data = await graphqlRequest<{ profiles: Profile[] }>(nhost, GET_MY_PROFILE, {
      userId,
    })
    const profile = data.profiles[0]
    return profile ? withDefaultExerciseLocale(profile) : null
  } catch (error) {
    if (isGoalCoachingRemindersSchemaError(error)) {
      return fetchMyProfileWithoutGoalCoachingField(nhost, userId)
    }

    if (isOnboardingCompletedAtSchemaError(error)) {
      try {
        const data = await graphqlRequest<{
          profiles: Array<Omit<Profile, 'onboarding_completed_at'>>
        }>(nhost, GET_MY_PROFILE_ONBOARDING_LEGACY, { userId })
        const profile = data.profiles[0]
        return profile
          ? withGoalCoachingFallback(
              withOnboardingFallback(withDefaultExerciseLocale(profile), true),
            )
          : null
      } catch (legacyError) {
        if (isGoalCoachingRemindersSchemaError(legacyError)) {
          return fetchMyProfileWithoutGoalCoachingField(nhost, userId)
        }

        if (!isExerciseLocaleSchemaError(legacyError)) {
          throw legacyError
        }
      }
    }

    if (!isExerciseLocaleSchemaError(error)) {
      throw error
    }

    const data = await graphqlRequest<{
      profiles: Array<Omit<Profile, 'exercise_locale' | 'onboarding_completed_at'>>
    }>(nhost, GET_MY_PROFILE_LEGACY, { userId })
    const profile = data.profiles[0]
    return profile
      ? withGoalCoachingFallback(
          withOnboardingFallback(withDefaultExerciseLocale(profile), true),
        )
      : null
  }
}

export async function updateMyProfile(
  nhost: NhostClient,
  profileId: string,
  changes: ProfileUpdateInput,
): Promise<Profile | null> {
  const { onboarding_completed_at: _ignoredOnboarding, role, ...safeChanges } = changes
  const sanitizedChanges: ProfileUpdateInput = { ...safeChanges }

  if (role && (role as string) !== 'admin') {
    sanitizedChanges.role = role
  }

  try {
    const data = await graphqlRequest<{ update_profiles_by_pk: Profile | null }>(
      nhost,
      UPDATE_MY_PROFILE,
      { id: profileId, changes: sanitizedChanges },
    )
    const profile = data.update_profiles_by_pk
    return profile ? withDefaultExerciseLocale(profile) : null
  } catch (error) {
    if (isGoalCoachingRemindersSchemaError(error)) {
      const {
        goal_coaching_reminders_enabled: remindersEnabled,
        ...legacyChanges
      } = sanitizedChanges

      if (remindersEnabled === false) {
        setGoalCoachingRemindersDisabled(true)
      } else if (remindersEnabled === true) {
        setGoalCoachingRemindersDisabled(false)
      }

      if (Object.keys(legacyChanges).length === 0) {
        return fetchMyProfile(nhost, profileId)
      }

      const data = await graphqlRequest<{
        update_profiles_by_pk: Omit<Profile, 'goal_coaching_reminders_enabled'> | null
      }>(nhost, UPDATE_MY_PROFILE_GOAL_COACHING_LEGACY, {
        id: profileId,
        changes: legacyChanges,
      })

      const profile = data.update_profiles_by_pk
      return profile
        ? withGoalCoachingFallback(withDefaultExerciseLocale(profile))
        : null
    }

    if (isOnboardingCompletedAtSchemaError(error)) {
      const { onboarding_completed_at: _ignored, ...legacyChanges } = sanitizedChanges

      if (Object.keys(legacyChanges).length === 0) {
        return fetchMyProfile(nhost, profileId)
      }

      const data = await graphqlRequest<{
        update_profiles_by_pk: Omit<Profile, 'onboarding_completed_at'> | null
      }>(nhost, UPDATE_MY_PROFILE_ONBOARDING_LEGACY, {
        id: profileId,
        changes: legacyChanges,
      })

      const profile = data.update_profiles_by_pk
      return profile
        ? withGoalCoachingFallback(
            withOnboardingFallback(withDefaultExerciseLocale(profile), true),
          )
        : null
    }

    if (!isExerciseLocaleSchemaError(error)) {
      throw error
    }

    const { exercise_locale: _ignoredLocale, ...legacyChanges } = sanitizedChanges
    const data = await graphqlRequest<{
      update_profiles_by_pk: Omit<Profile, 'exercise_locale'> | null
    }>(nhost, UPDATE_MY_PROFILE_LEGACY, { id: profileId, changes: legacyChanges })

    const profile = data.update_profiles_by_pk
    return profile
      ? withGoalCoachingFallback(withDefaultExerciseLocale(profile))
      : null
  }
}
