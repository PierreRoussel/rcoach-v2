import { formatActivityDuration } from '@/lib/activity/format'
import { activityMarks, splitDurations } from '@/lib/activity/session'
import type { ActivityDraft, ActivityResult, ActivityView } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'

export const ROUND = 'round'

export function roundDurations(activity: Pick<ActivityView, 'details'>): number[] {
  const { rounds } = activity.details
  return Array.isArray(rounds) ? rounds.filter((round): round is number => typeof round === 'number' && round >= 0) : []
}

export function buildWodResult({ draft }: { draft?: ActivityDraft }): ActivityResult {
  const rounds = draft ? splitDurations(activityMarks(draft.events, ROUND)) : []
  return { details: { v: 1, ...(rounds.length > 0 ? { rounds } : {}) } }
}

export function wodSummary(activity: ActivityView): string {
  const count = roundDurations(activity).length
  const duration = formatActivityDuration(activity.moving_seconds)
  return count > 0 ? `${countLabel(count, 'tour', 'tours')} en ${duration}` : duration
}
