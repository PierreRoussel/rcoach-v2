/**
 * RS-P2-02 — heure de fin cohérente : jamais avant le début, et proposition de
 * « terminer à l'heure de la dernière série » quand la séance dépasse 4 h
 * (séance oubliée ouverte, horloge modifiée).
 */
export const LONG_WORKOUT_MS = 4 * 3_600_000
/** Même borne que la contrainte serveur workouts_duration_bounds. */
export const MAX_WORKOUT_DURATION_MS = 24 * 3_600_000

export function lastCompletedSetAt(
  exercises: Array<{ sets: Array<{ completedAt?: string | null }> }>,
): string | null {
  let last: string | null = null
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      if (set.completedAt && (!last || set.completedAt > last)) last = set.completedAt
    }
  }
  return last
}

/** Fin bornée dans [début, début + 24 h]. */
export function clampWorkoutEndedAt(startedAt: string, endedAt: string): string {
  const start = Date.parse(startedAt)
  const end = Date.parse(endedAt)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return endedAt
  if (end < start) return new Date(start).toISOString()
  if (end - start > MAX_WORKOUT_DURATION_MS) return new Date(start + MAX_WORKOUT_DURATION_MS).toISOString()
  return endedAt
}

/** Heure de la dernière série à proposer si la séance est anormalement longue, sinon null. */
export function suggestedEndForLongWorkout(
  startedAt: string,
  now: string,
  lastSetAt: string | null,
): string | null {
  const start = Date.parse(startedAt)
  const end = Date.parse(now)
  if (!lastSetAt || !Number.isFinite(start) || !Number.isFinite(end)) return null
  if (end - start <= LONG_WORKOUT_MS) return null
  const last = Date.parse(lastSetAt)
  if (!Number.isFinite(last) || last < start || last >= end) return null
  return lastSetAt
}
