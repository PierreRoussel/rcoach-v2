import { toPlannedSet, type PlannedLine, type PlannedSet } from '@/lib/schedule/planned-loads'
import { pickLastExercisePerformanceRow } from '@/lib/workout/last-exercise-performance'

export type LastLoadsRow = {
  exercise_id: string
  equipment?: string | null
  exercise?: { id: string; equipment?: string | null } | null
  workout: { id: string; started_at: string } | null
  sets: Array<{
    set_type: string | null
    weight_kg: number | string | null
    reps: number | null
    duration_seconds?: number | null
  }>
}

export type LastLoads = { startedAt: string; sets: PlannedSet[] }

/** Dernières séries de travail sur ce mouvement et cet appareil ; `rows` va du plus récent au plus ancien. */
export function lastLoadsForLine(
  rows: LastLoadsRow[],
  line: Pick<PlannedLine, 'exerciseId' | 'equipment'>,
): LastLoads | null {
  const candidates = rows.filter(
    (row) =>
      row.exercise_id === line.exerciseId &&
      row.workout != null &&
      row.sets.some((set) => set.set_type !== 'warmup' && (set.reps != null || set.duration_seconds != null)),
  )
  const row = pickLastExercisePerformanceRow(candidates, line.equipment)
  if (!row?.workout) return null
  return {
    startedAt: row.workout.started_at,
    sets: row.sets
      .filter((set) => set.set_type !== 'warmup')
      .map((set) =>
        toPlannedSet({
          setType: set.set_type,
          weightKg: set.weight_kg,
          reps: set.reps,
          durationSeconds: set.duration_seconds,
        }),
      ),
  }
}
