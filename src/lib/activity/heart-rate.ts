import type { ActivityView } from '@/lib/activity/types'
import { measuredPerMinute } from '@/lib/group-class/heart-rate-sync'
import type { HeartRateRecap } from '@/lib/health/read-heart-rate-summary'
import { MIN_WEAR_SAMPLES, zoneMinutesFromPerMinute } from '@/lib/workout/recap-metrics'

/**
 * Cardio d'une séance de sport, rangé dans `details.hr` et pas dans `workout_heart_rate` : cette
 * table est lisible par le coach, le détail d'un autre sport ne l'est que par la personne.
 */
export type ActivityHeartRate = {
  avg: number
  max: number
  /** FC max de référence au moment de la séance, pour les zones. */
  ref: number
  /** Moyenne de chaque minute ; 0 : rien de mesuré. */
  perMinute: number[]
}

const DAY_MS = 86_400_000
/** Une montre peut se synchroniser après coup ; ensuite, on ne relit plus. */
const READ_DAYS = 7
const isBpm = (value: unknown): value is number => typeof value === 'number' && value > 0 && value <= 300

export function activityHeartRate({ details }: Pick<ActivityView, 'details'>): ActivityHeartRate | null {
  const hr = details.hr as Partial<ActivityHeartRate> | null | undefined
  if (!isBpm(hr?.avg) || !isBpm(hr.max) || !isBpm(hr.ref) || !Array.isArray(hr.perMinute)) return null
  return { avg: hr.avg, max: hr.max, ref: hr.ref, perMinute: hr.perMinute.map((bpm) => (isBpm(bpm) ? bpm : 0)) }
}

export function canReadHeartRate(endedAt: string | null | undefined, now: number): endedAt is string {
  const age = now - Date.parse(endedAt ?? '')
  return age >= 0 && age <= READ_DAYS * DAY_MS
}

/** Trop peu de mesures : mieux vaut attendre la synchronisation que figer une courbe vide. */
export function summarizeHeartRate(recap: HeartRateRecap, durationSeconds: number, maxHeartRate: number): ActivityHeartRate | null {
  if (recap.samples.length < MIN_WEAR_SAMPLES) return null
  return {
    avg: Math.round(recap.avgBpm),
    max: Math.round(recap.maxBpm),
    ref: Math.round(maxHeartRate),
    perMinute: measuredPerMinute(recap.samples, durationSeconds),
  }
}

/** Minutes à 80 % ou plus de la FC max. */
export function hardMinutes({ perMinute, ref }: ActivityHeartRate): number {
  const zones = zoneMinutesFromPerMinute(perMinute, ref)
  return zones[3]! + zones[4]!
}
