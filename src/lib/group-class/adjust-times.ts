import { localTimeKey } from '@/lib/group-class/format'

const MINUTE = 60_000
const DAY_MINUTES = 24 * 60
const MIN_DURATION = 5 * MINUTE
const MAX_DURATION = 6 * 60 * MINUTE

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Décale un instant vers une autre heure locale, par le plus court chemin (passage de minuit). */
function shift(iso: string, time: string, timeZone: string): number {
  let delta = minutesOf(time) - minutesOf(localTimeKey(iso, timeZone))
  if (delta > DAY_MINUTES / 2) delta -= DAY_MINUTES
  if (delta < -DAY_MINUTES / 2) delta += DAY_MINUTES
  return Date.parse(iso) + delta * MINUTE
}

export function adjustedSpan(
  workout: { started_at: string; ended_at: string },
  start: string,
  end: string,
  timeZone: string,
  now: Date,
): { started_at: string; ended_at: string } | { error: string } {
  if (!/^\d{2}:\d{2}/.test(start) || !/^\d{2}:\d{2}/.test(end)) return { error: 'Indique les deux heures.' }
  const from = shift(workout.started_at, start, timeZone)
  const to = shift(workout.ended_at, end, timeZone)
  if (to - from < MIN_DURATION) return { error: 'La fin doit suivre le début.' }
  if (to - from > MAX_DURATION) return { error: 'La séance ne peut pas dépasser 6 h.' }
  if (to > now.getTime()) return { error: 'La fin est dans le futur.' }
  return { started_at: new Date(from).toISOString(), ended_at: new Date(to).toISOString() }
}
