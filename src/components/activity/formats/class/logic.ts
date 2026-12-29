import { formatActivityDuration } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'
import type { ActivityDraft, ActivityResult, ActivityView } from '@/lib/activity/types'
import { countLabel } from '@/lib/i18n/plural'

export const MOMENT = 'moment'

/** Instants marqués, en secondes depuis le début. */
export function classMoments(activity: Pick<ActivityView, 'details'>): number[] {
  const { moments } = activity.details
  if (!Array.isArray(moments)) return []
  return moments.flatMap((moment: { t?: unknown } | null) => (typeof moment?.t === 'number' ? [moment.t] : []))
}

export function buildClassResult({ draft }: { draft?: ActivityDraft }): ActivityResult {
  const moments = draft ? activityMarks(draft.events, MOMENT).map(({ t }) => ({ t })) : []
  return { details: { v: 1, ...(moments.length > 0 ? { moments } : {}) } }
}

export function classSummary(activity: ActivityView): string {
  const count = classMoments(activity).length
  const duration = formatActivityDuration(activity.moving_seconds)
  return count > 0 ? `${duration}, ${countLabel(count, 'moment marqué', 'moments marqués')}` : duration
}
