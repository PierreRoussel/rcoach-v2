import type { NhostClient } from '@nhost/nhost-js'

import { rememberSport } from '@/lib/activity/recent-sports'
import {
  activeSeconds,
  activityEndedAt,
  activityStartedAt,
} from '@/lib/activity/session'
import { MAX_SPORT_LABEL, type Sport } from '@/lib/activity/sports'
import type { ActivityDraft, ActivityFields, ActivityResult } from '@/lib/activity/types'
import {
  isWorkoutSyncDeferredError,
  syncWorkoutDraft,
  type WorkoutDraftForSync,
} from '@/lib/graphql/sync-queue'

const MAX_DISTANCE_M = 1_000_000

function boundedDistance(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null
  return Math.min(MAX_DISTANCE_M, Math.round(value))
}

/** Séance en direct terminée → même envoi (et même file hors ligne) que la musculation. */
export function activityDraftToSync(draft: ActivityDraft, result: ActivityResult): WorkoutDraftForSync {
  const endedAt = activityEndedAt(draft.events)
  return {
    title: draft.sportLabel,
    startedAt: new Date(activityStartedAt(draft.events)).toISOString(),
    endedAt: new Date(endedAt).toISOString(),
    clientId: draft.clientId,
    exercises: [],
    perceivedEffort: draft.perceivedEffort,
    activity: {
      sport_key: draft.sportKey,
      sport_label: draft.sportLabel.slice(0, MAX_SPORT_LABEL),
      format: draft.format,
      entry: 'live',
      moving_seconds: activeSeconds(draft.events, endedAt),
      distance_m: boundedDistance(result.distanceM),
      details: result.details,
    },
  }
}

export type ManualActivity = {
  clientId: string
  sport: Pick<Sport, 'key' | 'label' | 'format'>
  startedAt: Date
  minutes: number
  fields: ActivityFields
  perceivedEffort: number | null
}

export function manualActivityError(input: Pick<ManualActivity, 'startedAt' | 'minutes'>, now: Date): string | null {
  const start = input.startedAt.getTime()
  if (!Number.isFinite(start)) return 'Indique la date et l’heure de ta séance.'
  if (!Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > 1_440) {
    return 'Indique une durée entre 1 minute et 24 heures.'
  }
  if (start + input.minutes * 60_000 > now.getTime()) return 'Cette séance finirait dans le futur.'
  return null
}

export function manualActivityToSync(input: ManualActivity, result: ActivityResult): WorkoutDraftForSync {
  return {
    title: input.sport.label,
    startedAt: input.startedAt.toISOString(),
    endedAt: new Date(input.startedAt.getTime() + input.minutes * 60_000).toISOString(),
    clientId: input.clientId,
    exercises: [],
    perceivedEffort: input.perceivedEffort,
    activity: {
      sport_key: input.sport.key,
      sport_label: input.sport.label.slice(0, MAX_SPORT_LABEL),
      format: input.sport.format,
      entry: 'manual',
      moving_seconds: input.minutes * 60,
      distance_m: boundedDistance(result.distanceM),
      details: result.details,
    },
  }
}

/** Identifiant de la séance, ou `null` si elle attend le retour du réseau. */
export async function saveActivity(nhost: NhostClient, payload: WorkoutDraftForSync): Promise<string | null> {
  if (payload.activity) rememberSport(payload.activity.sport_key)
  try {
    return await syncWorkoutDraft(nhost, payload)
  } catch (error) {
    if (isWorkoutSyncDeferredError(error)) return null
    throw error
  }
}
