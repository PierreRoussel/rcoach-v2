import { formatActivityDuration } from '@/lib/activity/format'
import { activityMarks } from '@/lib/activity/session'
import type { ActivityDraft, ActivityFields, ActivityResult, ActivityView } from '@/lib/activity/types'

export const POINT = 'point'
export type Side = 'us' | 'them'

const isSide = (value: unknown): value is Side => value === 'us' || value === 'them'

/** Qui a marqué, dans l'ordre. */
export function draftPoints(draft: ActivityDraft): Side[] {
  return activityMarks(draft.events, POINT).flatMap(({ value }) => (isSide(value) ? [value] : []))
}

export function matchPoints(activity: Pick<ActivityView, 'details'>): Side[] {
  const { points } = activity.details
  return Array.isArray(points) ? points.filter(isSide) : []
}

export function countSides(points: readonly Side[]): { us: number; them: number } {
  const us = points.filter((side) => side === 'us').length
  return { us, them: points.length - us }
}

export function parseScore(value: unknown): number | null {
  return typeof value === 'string' && /^\s*\d{1,3}\s*$/.test(value) ? Number(value) : null
}

export function matchFieldsError(fields: ActivityFields): string | null {
  return (parseScore(fields.us) === null) === (parseScore(fields.them) === null) ? null : 'Indique les deux scores.'
}

export function matchScore(activity: Pick<ActivityView, 'details'>): { us: number; them: number } | null {
  const { score } = activity.details as { score?: { us?: unknown; them?: unknown } }
  return typeof score?.us === 'number' && typeof score.them === 'number' ? { us: score.us, them: score.them } : null
}

/** Le score saisi à la fin l'emporte sur celui compté pendant le match. */
export function buildMatchResult({ draft, fields }: { draft?: ActivityDraft; fields: ActivityFields }): ActivityResult {
  const points = draft ? draftPoints(draft) : []
  const us = parseScore(fields.us)
  const them = parseScore(fields.them)
  const score = us !== null && them !== null ? { us, them } : points.length > 0 ? countSides(points) : null
  return { details: { v: 1, ...(points.length > 0 ? { points } : {}), ...(score ? { score } : {}) } }
}

export function matchSummary(activity: ActivityView): string {
  const score = matchScore(activity)
  const duration = formatActivityDuration(activity.moving_seconds)
  return score ? `${score.us} à ${score.them}, ${duration}` : duration
}
