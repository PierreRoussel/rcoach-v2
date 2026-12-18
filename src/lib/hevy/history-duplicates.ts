/**
 * Doublons d'import d'historique (Hevy / Strong) : une séance du fichier dont
 * l'heure de début tombe dans la même minute qu'une séance déjà enregistrée est
 * considérée comme déjà présente (réimport du même fichier, exports qui se
 * chevauchent). La comparaison porte sur l'instant (UTC) : le fuseau d'écriture
 * des dates (`Z`, `+01:00`…) n'a pas d'effet. Le nom n'est pas comparé, car
 * l'utilisateur a pu renommer la séance après un premier import.
 */
import type { ParsedHevyWorkout } from '@/lib/hevy/import'

const MINUTE_MS = 60_000

/** Minute (depuis l'epoch UTC) d'un instant ISO, ou `null` si illisible. */
export function startMinuteKey(iso: string): number | null {
  const time = Date.parse(iso)
  return Number.isNaN(time) ? null : Math.floor(time / MINUTE_MS)
}

/** Plage de dates du fichier, élargie aux minutes entières, pour chercher les séances existantes. */
export function historyImportRange(workouts: Pick<ParsedHevyWorkout, 'startedAt'>[]) {
  const keys = workouts
    .map((workout) => startMinuteKey(workout.startedAt))
    .filter((key): key is number => key != null)
  if (keys.length === 0) return null
  return {
    start: new Date(Math.min(...keys) * MINUTE_MS),
    end: new Date((Math.max(...keys) + 1) * MINUTE_MS - 1),
  }
}

/** Indices des séances du fichier déjà présentes parmi `existing`. */
export function findDuplicateWorkoutIndexes(
  workouts: Pick<ParsedHevyWorkout, 'startedAt'>[],
  existing: Array<{ started_at: string }>,
): Set<number> {
  const existingKeys = new Set(
    existing.map((workout) => startMinuteKey(workout.started_at)).filter((key) => key != null),
  )
  const duplicates = new Set<number>()
  workouts.forEach((workout, index) => {
    const key = startMinuteKey(workout.startedAt)
    if (key != null && existingKeys.has(key)) duplicates.add(index)
  })
  return duplicates
}
