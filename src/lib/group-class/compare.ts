import { formatDay, formatDayShort } from '@/lib/group-class/format'
import type { GroupClassWorkout, PreviousVisit } from '@/lib/group-class/types'
import {
  effortScoreFromPerMinute,
  formatScore,
  zoneMinutesFromPerMinute,
  type RecapModel,
} from '@/lib/workout/recap-metrics'

export type LinkedClassWorkout = Extract<GroupClassWorkout, { linked: true }>

/** Part de minutes mesurées en dessous de laquelle une courbe tromperait. */
const MIN_CURVE_COVERAGE = 0.7
const MIN_TREND_VISITS = 3
const MAX_TREND_VISITS = 8
/** Un point d'écart au plus : le ressenti est « le même ». */
const SAME_FEELING = 1
const MIN_LOWER_BPM = 2

export type TrendPoint = { startedAt: string; avgBpm: number }

export type ClassComparison = {
  /** Dernière venue qui a du cardio, sinon rien à comparer. */
  reference: PreviousVisit | null
  referenceLabel: string | null
  avgDelta: number | null
  maxDelta: number | null
  effortDelta: number | null
  /** Minutes par zone de la référence, recalculées avec la même FC max. */
  referenceZones: number[] | null
  curve: number[] | null
  referenceCurve: number[] | null
  trend: TrendPoint[] | null
}

/** Courbe affichable : assez de minutes réellement mesurées. */
export function curveOf(perMinute: readonly number[] | null | undefined): number[] | null {
  if (!perMinute || perMinute.length < 2) return null
  const measured = perMinute.filter((bpm) => bpm > 0).length
  return measured / perMinute.length >= MIN_CURVE_COVERAGE ? [...perMinute] : null
}

export function compareWithLastVisit(input: {
  startedAt: string
  timeZone: string
  heart: Pick<NonNullable<RecapModel['heart']>, 'avgBpm' | 'maxBpm' | 'perMinute' | 'maxHeartRate'> | null
  summary?: { avgBpm: number; maxBpm: number } | null
  previous: readonly PreviousVisit[]
}): ClassComparison {
  const { heart, previous } = input
  const now = heart ?? input.summary ?? null
  const reference = now ? (previous.find((visit) => visit.avg_bpm !== null) ?? null) : null
  const referenceMinutes = reference?.per_minute?.some((bpm) => bpm > 0) ? reference.per_minute : null
  const comparable = heart !== null && referenceMinutes !== null

  const trend = now
    ? [
        ...previous
          .filter((visit) => visit.avg_bpm !== null)
          .slice(0, MAX_TREND_VISITS - 1)
          .map((visit) => ({ startedAt: visit.started_at, avgBpm: visit.avg_bpm as number }))
          .reverse(),
        { startedAt: input.startedAt, avgBpm: now.avgBpm },
      ]
    : []

  return {
    reference,
    referenceLabel: reference ? formatDayShort(reference.started_at, input.timeZone) : null,
    avgDelta: now && reference?.avg_bpm != null ? now.avgBpm - reference.avg_bpm : null,
    maxDelta: now && reference?.max_bpm != null ? now.maxBpm - reference.max_bpm : null,
    effortDelta: comparable
      ? Math.round(
          (effortScoreFromPerMinute(heart.perMinute, heart.maxHeartRate) -
            effortScoreFromPerMinute(referenceMinutes, heart.maxHeartRate)) *
            10,
        ) / 10
      : null,
    referenceZones: comparable ? zoneMinutesFromPerMinute(referenceMinutes, heart.maxHeartRate) : null,
    curve: curveOf(heart?.perMinute),
    referenceCurve: comparable ? curveOf(referenceMinutes) : null,
    trend: trend.length >= MIN_TREND_VISITS ? trend : null,
  }
}

/** « 6 de moins que le 5 janvier » : l'écart est décrit, jamais jugé. */
export function deltaLabel(delta: number, reference?: string | null): string {
  const suffix = reference ? ` que le ${reference}` : ''
  if (delta === 0) return reference ? `Pareil que le ${reference}` : 'Pareil'
  const amount = Number.isInteger(delta) ? String(Math.abs(delta)) : formatScore(Math.abs(delta))
  return `${amount} de ${delta > 0 ? 'plus' : 'moins'}${suffix}`
}

/** Phrase sous le ressenti, comparée à la venue de référence. */
export function feelingNote(input: {
  effort: number
  avgDelta: number | null
  previous: Pick<PreviousVisit, 'perceived_effort' | 'started_at'> | null
  timeZone: string
}): string | null {
  const before = input.previous?.perceived_effort
  if (before == null || !input.previous) return null
  const day = formatDayShort(input.previous.started_at, input.timeZone)
  const same = Math.abs(input.effort - before) <= SAME_FEELING
  if (same && input.avgDelta !== null && input.avgDelta <= -MIN_LOWER_BPM) {
    return `Même ressenti, cœur plus bas. Tu avais noté ${before} le ${day}.`
  }
  return `Ressenti ${input.effort} cette fois, ${before} le ${day}.`
}

/** « mardi 19 janvier » : dernier jour où l'app relit la montre. */
export function heartRateDeadlineLabel(endedAt: string, windowMs: number, timeZone: string): string {
  return formatDay(new Date(Date.parse(endedAt) + windowMs).toISOString(), timeZone)
}
