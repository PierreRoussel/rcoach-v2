import { formatClock } from '@/lib/activity/format'
import { activityMarks, splitDurations } from '@/lib/activity/session'
import type { ActivityDraft, ActivityFields, ActivityResult, ActivityView } from '@/lib/activity/types'

export const LAP = 'lap'

/** « 8,2 » ou « 8.2 » → 8200 m ; vide ou illisible → null. */
export function parseKilometers(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\s*\d{1,3}([.,]\d{1,3})?\s*$/.test(value)) return null
  const meters = Math.round(Number(value.trim().replace(',', '.')) * 1_000)
  return meters > 0 ? meters : null
}

export function distanceFieldsError(fields: ActivityFields): string | null {
  const typed = typeof fields.kilometers === 'string' && fields.kilometers.trim() !== ''
  return typed && parseKilometers(fields.kilometers) === null
    ? 'Écris un nombre de kilomètres, par exemple 8,2.'
    : null
}

export function formatKilometers(meters: number): string {
  return `${(meters / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km`
}

/** Secondes par kilomètre. */
export function paceSeconds(seconds: number, meters: number | null): number | null {
  return meters && meters > 0 && seconds > 0 ? Math.round(seconds / (meters / 1_000)) : null
}

export function lapDurations(activity: Pick<ActivityView, 'details'>): number[] {
  const { laps } = activity.details
  return Array.isArray(laps) ? laps.filter((lap): lap is number => typeof lap === 'number' && lap > 0) : []
}

export function buildDistanceResult({
  draft,
  fields,
}: {
  draft?: ActivityDraft
  fields: ActivityFields
}): ActivityResult {
  const laps = draft ? splitDurations(activityMarks(draft.events, LAP)) : []
  return {
    distanceM: parseKilometers(fields.kilometers),
    details: { v: 1, ...(laps.length > 0 ? { laps } : {}) },
  }
}

export function distanceSummary(activity: ActivityView): string {
  const duration = formatClock(activity.moving_seconds)
  return activity.distance_m ? `${formatKilometers(activity.distance_m)} en ${duration}` : duration
}

/** Hauteur d'une barre, de 0,42 (le tour le plus lent) à 1 (le plus rapide). */
export function lapHeights(laps: readonly number[]): number[] {
  const slowest = Math.max(...laps)
  const spread = slowest - Math.min(...laps)
  return laps.map((lap) => (spread === 0 ? 0.75 : 0.42 + (0.58 * (slowest - lap)) / spread))
}
