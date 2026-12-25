/**
 * Records d'une séance : charge, lest, reps au poids du corps et durée (SPEC-ATH-024).
 * Les badges gardent leur propre décompte, en charge seule (`countWorkoutPersonalRecords`).
 */
import type { WorkoutSummary } from '@/lib/graphql/operations'
import {
  isBodyweightRepsLine,
  isWorkingSet,
  liftsFullBodyweight,
  setKindOf,
} from '@/lib/stats/exercise-metric'
import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import {
  exerciseInstanceKey,
  normalizeInstanceEquipment,
} from '@/lib/workout/exercise-instance-key'

type WorkoutExercise = WorkoutSummary['workout_exercises'][number]
type WorkoutSet = WorkoutExercise['sets'][number]

export type PersonalRecordKind = 'volume' | 'oneRm' | 'addedLoad' | 'reps' | 'duration'

export const PERSONAL_RECORD_LABELS: Record<PersonalRecordKind, string> = {
  volume: 'Record volume',
  oneRm: 'Record 1RM',
  addedLoad: 'Record lest',
  reps: 'Record reps',
  duration: 'Record durée',
}

export type PersonalRecordHit = {
  exerciseId: string
  /** Équipement de la ligne (normalisé) : un record par instance (Squat barre ≠ haltères). */
  equipment: string
  exerciseName: string
  exerciseNameFr?: string | null
  /** null pour un record sans charge. */
  weightKg: number | null
  reps: number | null
  durationSeconds: number | null
  /** La charge est un lest ajouté au poids du corps. */
  isAddedLoad: boolean
  /** Meilleure valeur avant la séance, dans l'unité du record (kg, reps ou s) ; null la première fois. */
  previousBest: number | null
  kinds: PersonalRecordKind[]
}

type ExerciseBest = {
  volume: number
  oneRm: number
  weightKg: number
  /** Reps faites avec le lest le plus lourd. */
  repsAtMaxWeight: number
  reps: number
  durationSeconds: number
}

const NO_BEST: ExerciseBest = {
  volume: 0,
  oneRm: 0,
  weightKg: 0,
  repsAtMaxWeight: 0,
  reps: 0,
  durationSeconds: 0,
}

/** Étirements et automassages : durer plus longtemps n'y est pas un record. */
const NO_RECORD_NAME = /stretch|foam rol/i

function lineKey(line: WorkoutExercise) {
  return exerciseInstanceKey(
    line.exercise?.id ?? line.id,
    line.equipment ?? line.exercise?.equipment,
  )
}

/** Une série en durée sans charge ni reps. */
function isPlainDuration(set: WorkoutSet) {
  return setKindOf(set) === 'duration' && !((set.weight_kg ?? 0) > 0)
}

function withSet(best: ExerciseBest, set: WorkoutSet): ExerciseBest {
  if (!isWorkingSet(set)) return best
  const next = { ...best }
  const reps = set.reps ?? 0
  const kind = setKindOf(set)
  if (kind === 'load') {
    const weightKg = set.weight_kg!
    next.volume = Math.max(best.volume, weightKg * reps)
    next.oneRm = Math.max(best.oneRm, estimateOneRepMax(weightKg, reps))
    if (weightKg > best.weightKg || (weightKg === best.weightKg && reps > best.repsAtMaxWeight)) {
      next.weightKg = weightKg
      next.repsAtMaxWeight = reps
    }
  } else if (kind === 'reps') {
    next.reps = Math.max(best.reps, reps)
  } else if (isPlainDuration(set)) {
    next.durationSeconds = Math.max(best.durationSeconds, set.duration_seconds!)
  }
  return next
}

/** `history` : avant la séance ; `running` : avec les séries déjà faites dans la séance. */
function recordKinds(
  line: WorkoutExercise,
  set: WorkoutSet,
  history: ExerciseBest,
  running: ExerciseBest,
): PersonalRecordKind[] {
  if (!isWorkingSet(set) || NO_RECORD_NAME.test(line.exercise?.name ?? '')) return []
  const reps = set.reps ?? 0
  const kind = setKindOf(set)

  if (kind === 'load') {
    const weightKg = set.weight_kg!
    const kinds: PersonalRecordKind[] = []
    if (weightKg * reps > running.volume) kinds.push('volume')
    if (liftsFullBodyweight(line.exercise)) {
      if (
        weightKg > running.weightKg ||
        (weightKg === running.weightKg && reps > running.repsAtMaxWeight)
      ) {
        kinds.push('addedLoad')
      }
    } else if (estimateOneRepMax(weightKg, reps) > running.oneRm) {
      kinds.push('oneRm')
    }
    return kinds
  }

  // Sans charge, il faut un historique : une première fois n'est pas un record.
  if (kind === 'reps') {
    return history.reps > 0 && reps > running.reps && isBodyweightRepsLine(line) ? ['reps'] : []
  }
  return isPlainDuration(set) &&
    history.durationSeconds > 0 &&
    set.duration_seconds! > running.durationSeconds
    ? ['duration']
    : []
}

type RecordSet = {
  line: WorkoutExercise
  set: WorkoutSet
  kinds: PersonalRecordKind[]
  history: ExerciseBest
}

function findRecordSets(
  targetWorkout: WorkoutSummary,
  allWorkouts: readonly WorkoutSummary[],
): RecordSet[] {
  const targetTime = Date.parse(targetWorkout.started_at)
  const history = new Map<string, ExerciseBest>()
  for (const workout of allWorkouts) {
    if (workout.id === targetWorkout.id || Date.parse(workout.started_at) >= targetTime) continue
    for (const line of workout.workout_exercises) {
      const key = lineKey(line)
      history.set(key, line.sets.reduce(withSet, history.get(key) ?? NO_BEST))
    }
  }

  const running = new Map(history)
  const found: RecordSet[] = []
  for (const line of targetWorkout.workout_exercises) {
    const key = lineKey(line)
    const before = history.get(key) ?? NO_BEST
    for (const set of line.sets) {
      const best = running.get(key) ?? NO_BEST
      const kinds = recordKinds(line, set, before, best)
      if (kinds.length > 0) found.push({ line, set, kinds, history: before })
      running.set(key, withSet(best, set))
    }
  }
  return found
}

function toHit({ line, set, kinds, history }: RecordSet): PersonalRecordHit {
  const kind = setKindOf(set)
  const previous =
    kind === 'load' ? history.weightKg : kind === 'reps' ? history.reps : history.durationSeconds
  return {
    exerciseId: line.exercise?.id ?? line.id,
    equipment: normalizeInstanceEquipment(line.equipment ?? line.exercise?.equipment),
    exerciseName: line.exercise?.name ?? 'Exercice supprimé',
    exerciseNameFr: line.exercise?.name_fr ?? null,
    weightKg: kind === 'load' ? set.weight_kg : null,
    reps: kind === 'duration' ? null : set.reps,
    durationSeconds: kind === 'duration' ? (set.duration_seconds ?? null) : null,
    isAddedLoad: kind === 'load' && kinds.includes('addedLoad'),
    previousBest: previous > 0 ? previous : null,
    kinds,
  }
}

export function personalRecordInstanceKey(
  record: Pick<PersonalRecordHit, 'exerciseId' | 'equipment'>,
) {
  return exerciseInstanceKey(record.exerciseId, record.equipment)
}

/** Force d'un record face à un autre du même exercice et de la même unité. */
function recordScore(record: PersonalRecordHit): number {
  if (record.weightKg == null) return record.durationSeconds ?? record.reps ?? 0
  // Lest : la charge d'abord, puis les reps. Charge : 1RM estimé.
  return record.isAddedLoad
    ? record.weightKg * 1000 + (record.reps ?? 0)
    : estimateOneRepMax(record.weightKg, record.reps ?? 0)
}

/** Meilleur record par instance et par unité (une traction peut battre son lest et ses reps). */
export function detectWorkoutPersonalRecords(
  targetWorkout: WorkoutSummary,
  allWorkouts: readonly WorkoutSummary[],
): PersonalRecordHit[] {
  const best = new Map<string, PersonalRecordHit>()
  for (const hit of findRecordSets(targetWorkout, allWorkouts).map(toHit)) {
    const unit = hit.weightKg != null ? 'load' : hit.reps != null ? 'reps' : 'duration'
    const key = `${personalRecordInstanceKey(hit)}:${unit}`
    const existing = best.get(key)
    if (!existing || recordScore(hit) > recordScore(existing)) {
      best.set(key, hit)
    } else if (recordScore(hit) === recordScore(existing)) {
      best.set(key, { ...existing, kinds: [...new Set([...existing.kinds, ...hit.kinds])] })
    }
  }
  return [...best.values()]
}

/** Nombre de séries record d'une séance (compteur des cartes). */
export function countWorkoutRecordSets(
  targetWorkout: WorkoutSummary,
  allWorkouts: readonly WorkoutSummary[],
): number {
  return findRecordSets(targetWorkout, allWorkouts).length
}
