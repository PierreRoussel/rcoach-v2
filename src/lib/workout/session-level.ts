import {
  adjustEmomTarget,
  adjustSets,
  type AdjustKind,
  type AdjustLevel,
  type PlannedSet,
} from '@/lib/cycle/adjust-session'
import type { ActiveExerciseDraft, ActiveSetDraft, ActiveWorkoutDraft } from '@/lib/db/dexie'
import { getExerciseTrackingKind } from '@/lib/workout/exercise-tracking'

export type SessionLevel = 'planned' | AdjustLevel

type LevelLine = {
  exerciseName: string
  equipment?: string | null
  trackingMode?: string | null
  supersetId?: number | null
}

const adjustKindOf = (line: LevelLine): AdjustKind =>
  getExerciseTrackingKind({
    name: line.exerciseName,
    equipment: line.equipment,
    trackingMode: line.trackingMode,
  })

/** Séries prévues à un niveau donné (aperçu et séance en cours : même calcul). */
export function setsForLevel<T extends PlannedSet>(line: LevelLine, sets: T[], level: SessionLevel): T[] {
  if (level === 'planned') return sets
  return adjustSets(sets, level, {
    kind: adjustKindOf(line),
    equipment: line.equipment,
    keepSetCount: line.supersetId != null,
  })
}

export function emomTargetForLevel<T extends LevelLine & { targetReps?: number | null; targetWeightKg?: number | null }>(
  line: T,
  level: SessionLevel,
): T {
  if (level === 'planned') return line
  return adjustEmomTarget(line, level, { kind: adjustKindOf(line), equipment: line.equipment })
}

const COMPARED_FIELDS = ['weightKg', 'reps', 'durationSeconds', 'setType'] as const
const sameValues = (a: ActiveSetDraft, b: ActiveSetDraft) =>
  COMPARED_FIELDS.every((field) => (a[field] ?? null) === (b[field] ?? null))

/** Valeur d'une série au nouveau niveau ; la saisie faite pendant la séance l'emporte. */
function moveSet(
  current: ActiveSetDraft,
  expected: ActiveSetDraft | undefined,
  target: ActiveSetDraft,
  to: SessionLevel,
): ActiveSetDraft {
  const base = expected && !sameValues(current, expected) ? current : { ...target, restSeconds: current.restSeconds }
  return { ...base, adjustedLevel: to === 'planned' ? undefined : to }
}

function applyLevelToSets(exercise: ActiveExerciseDraft, from: SessionLevel, to: SessionLevel): ActiveExerciseDraft {
  // Séance « comme prévu » (ou exercice ajouté depuis) : les valeurs actuelles sont le prévu.
  const captured = from === 'planned' || !exercise.plannedSets
  const planned = captured
    ? exercise.sets.map((set, plannedIndex) => ({ ...set, plannedIndex, adjustedLevel: undefined }))
    : exercise.plannedSets!
  const current = captured
    ? exercise.sets.map((set, plannedIndex) => ({ ...set, plannedIndex }))
    : exercise.sets
  const byIndex = (level: SessionLevel) =>
    new Map(setsForLevel(exercise, planned, level).map((set) => [set.plannedIndex!, set]))
  const expected = captured ? new Map(planned.map((set) => [set.plannedIndex!, set])) : byIndex(from)
  const target = byIndex(to)
  const present = new Set(current.map((set) => set.plannedIndex))

  const kept = current.flatMap((set) => {
    // Série validée ou ajoutée à la main : jamais modifiée.
    if (set.completedAt || set.plannedIndex == null) return [set]
    const next = target.get(set.plannedIndex)
    return next ? [moveSet(set, expected.get(set.plannedIndex), next, to)] : []
  })
  // Séries retirées par le niveau précédent, pas celles que la personne a supprimées.
  const restored = [...target.values()].filter(
    (set) => !present.has(set.plannedIndex) && !expected.has(set.plannedIndex!),
  )
  const lastPlanned = kept.map((set) => set.plannedIndex != null).lastIndexOf(true)
  const sets = [
    ...kept.slice(0, lastPlanned + 1),
    ...restored.map((set) => ({ ...set, completedAt: null, adjustedLevel: to === 'planned' ? undefined : to })),
    ...kept.slice(lastPlanned + 1),
  ].map((set, setIndex) => ({ ...set, setIndex }))

  return { ...exercise, plannedSets: to === 'planned' ? undefined : planned, sets }
}

function applyLevelToEmomTarget(exercise: ActiveExerciseDraft, from: SessionLevel, to: SessionLevel): ActiveExerciseDraft {
  const planned =
    from === 'planned' || !exercise.plannedTarget
      ? { targetReps: exercise.targetReps, targetWeightKg: exercise.targetWeightKg }
      : exercise.plannedTarget
  return {
    ...emomTargetForLevel({ ...exercise, ...planned }, to),
    plannedTarget: to === 'planned' ? undefined : planned,
  }
}

/** Passe la séance d'un niveau à l'autre, toujours à partir des valeurs prévues. */
export function applyLevelToExercises(
  exercises: ActiveExerciseDraft[],
  from: SessionLevel,
  to: SessionLevel,
  sessionMode?: string,
): ActiveExerciseDraft[] {
  if (from === to) return exercises
  return exercises.map((exercise) =>
    sessionMode === 'emom' ? applyLevelToEmomTarget(exercise, from, to) : applyLevelToSets(exercise, from, to),
  )
}

/** Niveau enregistré : le plus léger réellement appliqué à une série validée. */
export function adjustmentLevelOfDraft(draft: Pick<ActiveWorkoutDraft, 'sessionMode' | 'sessionLevel' | 'exercises'>): AdjustLevel | null {
  if (draft.sessionMode === 'emom') {
    return draft.sessionLevel && draft.sessionLevel !== 'planned' ? draft.sessionLevel : null
  }
  const levels = new Set(
    draft.exercises.flatMap((exercise) =>
      exercise.sets.filter((set) => set.completedAt).map((set) => set.adjustedLevel),
    ),
  )
  return levels.has('easy') ? 'easy' : levels.has('light') ? 'light' : null
}

/** Exercices tels que prévus : un modèle mis à jour ne garde jamais les charges allégées. */
export function plannedExercises(exercises: ActiveExerciseDraft[]): ActiveExerciseDraft[] {
  return exercises.map((exercise) =>
    exercise.plannedSets ? { ...exercise, sets: exercise.plannedSets, plannedSets: undefined } : exercise,
  )
}
