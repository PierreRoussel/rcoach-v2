import {
  exerciseInstanceKey,
  normalizeInstanceEquipment,
} from '@/lib/workout/exercise-instance-key'
import { formatLineSetSummary } from '@/lib/stats/exercise-metric'

export type HistoricalSet = {
  set_index: number
  weight_kg: number | null
  reps: number | null
  rpe?: number | null
  duration_seconds?: number | null
  distance_km?: number | null
  set_type?: string | null
}

export type HistoricalWorkoutExercise = {
  exercise_id: string
  /** Équipement de la ligne (absent si le repli de schéma l'a retiré). */
  equipment?: string | null
  tracking_mode?: string | null
  exercise?: { id: string; name?: string; equipment?: string | null } | null
  sets: HistoricalSet[]
}

export type HistoricalWorkout = {
  workout_template_id?: string | null
  started_at: string
  workout_exercises: HistoricalWorkoutExercise[]
}

/** Clé = `historyLineKey` (instance + rang de la ligne parmi les lignes de même instance). */
export type TemplateSetHistory = Map<string, Map<number, string>>

/** Ligne de séance / modèle pour l'historique : équipement de ligne, repli catalogue. */
export type HistoryLine = {
  exerciseId: string
  equipment?: string | null
  catalogEquipment?: string | null
}

/**
 * Clé d'historique par ligne : `exerciseInstanceKey` + rang parmi les lignes de même instance
 * (deux Squat barre dans la même séance gardent chacun leur « dernière fois »).
 */
export function historyLineKeys(lines: readonly HistoryLine[]): string[] {
  const seen = new Map<string, number>()
  return lines.map((line) => {
    const instanceKey = exerciseInstanceKey(
      line.exerciseId,
      line.equipment ?? line.catalogEquipment,
    )
    const rank = seen.get(instanceKey) ?? 0
    seen.set(instanceKey, rank + 1)
    return `${instanceKey}#${rank}`
  })
}

function workoutHistoryLines(workout: HistoricalWorkout): HistoryLine[] {
  return workout.workout_exercises.map((entry) => ({
    exerciseId: entry.exercise_id,
    equipment: entry.equipment,
    catalogEquipment: entry.exercise?.equipment,
  }))
}

export function workoutExerciseIds(workout: HistoricalWorkout): string[] {
  return workout.workout_exercises.map((entry) => entry.exercise_id)
}

/** Même mouvement ; équipement comparé seulement si les deux lignes le portent. */
function sameLine(
  left: { exerciseId: string; equipment?: string | null },
  right: { exerciseId: string; equipment?: string | null },
): boolean {
  if (left.exerciseId !== right.exerciseId) {
    return false
  }
  if (left.equipment == null || right.equipment == null) {
    return true
  }
  return normalizeInstanceEquipment(left.equipment) === normalizeInstanceEquipment(right.equipment)
}

export function workoutMatchesTemplate(
  workout: HistoricalWorkout,
  templateLines: readonly HistoryLine[],
): boolean {
  if (workout.workout_template_id) {
    return false
  }

  if (workout.workout_exercises.length !== templateLines.length) {
    return false
  }

  return workout.workout_exercises.every((entry, index) => {
    const templateLine = templateLines[index]
    return (
      templateLine != null &&
      sameLine(
        { exerciseId: entry.exercise_id, equipment: entry.equipment },
        templateLine,
      )
    )
  })
}

export function pickLastMatchingWorkout(
  workouts: HistoricalWorkout[],
  templateId: string,
  templateLines: readonly HistoryLine[],
): HistoricalWorkout | null {
  for (const workout of workouts) {
    if (workout.workout_template_id === templateId) {
      return workout
    }
  }

  for (const workout of workouts) {
    if (workoutMatchesTemplate(workout, templateLines)) {
      return workout
    }
  }

  return null
}

function summarizeSets(
  line: Pick<HistoricalWorkoutExercise, 'equipment' | 'tracking_mode' | 'exercise' | 'sets'>,
  options?: { includeRpe?: boolean },
): Map<number, string> {
  const setsByIndex = new Map<number, string>()
  const exercise = line.exercise ? { ...line.exercise, name: line.exercise.name ?? '' } : null
  for (const set of line.sets) {
    const summary = formatLineSetSummary(set, { ...line, exercise }, options)
    if (summary) {
      setsByIndex.set(set.set_index, summary)
    }
  }
  return setsByIndex
}

export function buildTemplateSetHistory(
  workout: HistoricalWorkout | null,
  options?: { includeRpe?: boolean },
): TemplateSetHistory {
  const history: TemplateSetHistory = new Map()

  if (!workout) {
    return history
  }

  const keys = historyLineKeys(workoutHistoryLines(workout))
  workout.workout_exercises.forEach((exercise, index) => {
    const setsByIndex = summarizeSets(exercise, options)
    const key = keys[index]
    if (key && setsByIndex.size > 0) {
      history.set(key, setsByIndex)
    }
  })

  return history
}

/** Séance libre : dernière performance par instance + rang, toutes séances confondues. */
export function buildExerciseSetHistoryFromWorkouts(
  lines: readonly HistoryLine[],
  workouts: ReadonlyArray<{
    started_at: string
    adjustment?: { level: string } | null
    workout_exercises: ReadonlyArray<{
      equipment?: string | null
      tracking_mode?: string | null
      exercise: { id: string; name?: string; equipment?: string | null } | null
      sets: HistoricalSet[]
    }>
  }>,
  options?: { includeRpe?: boolean },
): TemplateSetHistory {
  const history: TemplateSetHistory = new Map()
  const pending = new Set(historyLineKeys(lines))

  if (pending.size === 0) {
    return history
  }

  // Une séance allégée n'est pas une référence pour la suivante.
  const sortedWorkouts = workouts.filter((workout) => !workout.adjustment).sort(
    (left, right) =>
      new Date(right.started_at).getTime() - new Date(left.started_at).getTime(),
  )

  for (const workout of sortedWorkouts) {
    const entries = workout.workout_exercises.filter((entry) => entry.exercise?.id)
    const keys = historyLineKeys(
      entries.map((entry) => ({
        exerciseId: entry.exercise!.id,
        equipment: entry.equipment,
        catalogEquipment: entry.exercise?.equipment,
      })),
    )

    entries.forEach((entry, index) => {
      const key = keys[index]
      if (!key || !pending.has(key)) {
        return
      }
      const setsByIndex = summarizeSets(entry, options)
      if (setsByIndex.size > 0) {
        history.set(key, setsByIndex)
        pending.delete(key)
      }
    })

    if (pending.size === 0) {
      break
    }
  }

  return history
}

export function getLastSetSummary(
  history: TemplateSetHistory,
  historyKey: string | undefined,
  setIndex: number,
): string | null {
  if (!historyKey) {
    return null
  }
  return history.get(historyKey)?.get(setIndex) ?? null
}
