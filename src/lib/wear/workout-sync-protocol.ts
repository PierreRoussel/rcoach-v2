import { ambiguousExerciseIds, formatExerciseInstanceLabel } from '@/lib/workout/exercise-labels'
import {
  formatSetTargetHints,
  hasSetPrescription,
  type SetPrescription,
} from '@/lib/workout/set-prescription'

export const WEAR_SNAPSHOT_PATH = '/rcoach/workout_snapshot'
export const WEAR_COMMAND_PATH = '/rcoach/watch_command'
export const WEAR_OPEN_SESSION_PATH = '/rcoach/open_session'

export type WorkoutSetValues = {
  weightKg: number | null
  reps: number | null
  rpe?: number | null
}

export type WorkoutSnapshotPreviousSet = {
  weightKg: number | null
  reps: number | null
}

export type WorkoutSnapshotCurrentStep = {
  exerciseIndex: number
  setIndex: number
  exerciseName: string
  /** RS-P1-04 : identifiant de l'exercice courant, renvoyé par la montre. */
  exerciseId?: string | null
  setNumber: number
  totalSets: number
  weightKg: number | null
  reps: number | null
  rpe?: number | null
  previousSet?: WorkoutSnapshotPreviousSet | null
  /** Consignes de la série (« 8–12 · AMRAP · Tempo 3010 »), absentes des vieux snapshots. */
  prescriptionLabel?: string | null
}

export type WorkoutSnapshotExercise = {
  exerciseId: string
  exerciseName: string
  setsCount: number
  completedSetsCount: number
  suggestedSet: WorkoutSetValues
}

export type WorkoutSnapshot = {
  sessionId: string | null
  title: string
  activeStepIndex: number
  totalSteps: number
  currentStep: WorkoutSnapshotCurrentStep | null
  nextStepLabel: string | null
  exercises: WorkoutSnapshotExercise[]
  isResting: boolean
  restSecondsLeft: number
  restTargetSeconds: number
  defaultRestSeconds: number
  heartRateBpm?: number | null
  estimatedKcal?: number | null
  updatedAt: string
}

export type WatchCompleteStepCommand = {
  type: 'completeStep'
  exerciseIndex: number
  setIndex: number
  weightKg: number | null
  reps: number | null
  rpe?: number | null
  setType: 'normal' | 'warmup' | 'failure'
  /** RS-P1-04 : séance visée (snapshot.sessionId) ; absent sur les vieilles montres. */
  sessionId?: string | null
  /** RS-P1-04 : exercice visé à `exerciseIndex` ; absent sur les vieilles montres. */
  exerciseId?: string | null
}

/** @deprecated Use completeStep */
export type WatchLogSetCommand = Omit<WatchCompleteStepCommand, 'type'> & { type: 'logSet' }

export type WatchCommand =
  | WatchCompleteStepCommand
  | WatchLogSetCommand
  | { type: 'skipRest' }
  | { type: 'adjustRest'; deltaSeconds: number }
  | { type: 'nextExercise' }
  | { type: 'prevExercise' }
  | { type: 'ping' }

export type ActiveWorkoutSnapshotSource = {
  title: string
  startedAt: string | null
  defaultRestSeconds: number
  exercises: Array<{
    exerciseId: string
    exerciseName: string
    equipment?: string | null
    sets: Array<{
      setIndex: number
      weightKg: number | null
      reps: number | null
      rpe?: number | null
      completedAt?: string | null
    } & SetPrescription>
  }>
  activeStepIndex: number
  restTargetSeconds: number
  isResting: boolean
  restSecondsLeft: number
}

export function getPreviousSetValues(
  sets: Array<{
    weightKg: number | null
    reps: number | null
    completedAt?: string | null
  }>,
  setIndex: number,
): WorkoutSnapshotPreviousSet | null {
  if (setIndex > 0) {
    const previous = sets[setIndex - 1]
    if (previous) {
      return {
        weightKg: previous.weightKg,
        reps: previous.reps,
      }
    }
  }

  const lastCompleted = [...sets].reverse().find((set) => Boolean(set.completedAt))
  if (!lastCompleted) {
    return null
  }

  return {
    weightKg: lastCompleted.weightKg,
    reps: lastCompleted.reps,
  }
}

export function getSuggestedSetValues(
  sets: Array<{
    weightKg: number | null
    reps: number | null
    rpe?: number | null
    completedAt?: string | null
  }>,
  setIndex?: number,
): WorkoutSetValues {
  if (setIndex != null) {
    const planned = sets[setIndex]
    if (planned) {
      return {
        weightKg: planned.weightKg,
        reps: planned.reps,
        rpe: planned.rpe ?? null,
      }
    }
  }

  const lastCompleted = [...sets].reverse().find((set) => Boolean(set.completedAt))
  const lastSet = lastCompleted ?? sets.at(-1)

  return {
    weightKg: lastSet?.weightKg ?? null,
    reps: lastSet?.reps ?? null,
    rpe: lastSet?.rpe ?? null,
  }
}

/** Une ligne courte pour l'écran rond de la montre ; `null` sans consigne. */
export function formatWearPrescriptionLabel(
  set: (SetPrescription & { reps?: number | null }) | null,
): string | null {
  if (!set || !hasSetPrescription(set)) return null
  const hints = formatSetTargetHints(set)
  const parts = [hints.reps, hints.weight, ...hints.extras].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function buildWorkoutSnapshot(
  source: ActiveWorkoutSnapshotSource,
  options?: {
    steps?: Array<{ exerciseIndex: number; setIndex: number }>
    currentStep?: { exerciseIndex: number; setIndex: number } | null
    nextStepLabel?: string | null
  },
): WorkoutSnapshot {
  const steps = options?.steps ?? []
  const currentStep = options?.currentStep ?? steps[source.activeStepIndex] ?? null
  const currentExercise =
    currentStep != null ? source.exercises[currentStep.exerciseIndex] : null
  const currentSet =
    currentStep != null ? currentExercise?.sets[currentStep.setIndex] : null
  // Libellé « · Haltères » seulement si le mouvement est en double ; la montre tronque à l'affichage.
  const ambiguousIds = ambiguousExerciseIds(source.exercises)
  const labelOf = (exercise: ActiveWorkoutSnapshotSource['exercises'][number]) =>
    formatExerciseInstanceLabel(exercise.exerciseName, exercise.equipment, {
      disambiguate: ambiguousIds.has(exercise.exerciseId),
    })

  return {
    sessionId: source.startedAt,
    title: source.title,
    activeStepIndex: source.activeStepIndex,
    totalSteps: steps.length,
    currentStep: currentStep
      ? {
          exerciseIndex: currentStep.exerciseIndex,
          setIndex: currentStep.setIndex,
          exerciseName: currentExercise ? labelOf(currentExercise) : 'Exercice',
          exerciseId: currentExercise?.exerciseId ?? null,
          setNumber: currentStep.setIndex + 1,
          totalSets: currentExercise?.sets.length ?? 0,
          weightKg: currentSet?.weightKg ?? null,
          reps: currentSet?.reps ?? null,
          rpe: currentSet?.rpe ?? null,
          previousSet: currentExercise
            ? getPreviousSetValues(currentExercise.sets, currentStep.setIndex)
            : null,
          prescriptionLabel: formatWearPrescriptionLabel(currentSet ?? null),
        }
      : null,
    nextStepLabel: options?.nextStepLabel ?? null,
    exercises: source.exercises.map((exercise) => ({
      exerciseId: exercise.exerciseId,
      exerciseName: labelOf(exercise),
      setsCount: exercise.sets.length,
      completedSetsCount: exercise.sets.filter((set) => Boolean(set.completedAt)).length,
      suggestedSet: getSuggestedSetValues(exercise.sets),
    })),
    isResting: source.isResting,
    restSecondsLeft: source.restSecondsLeft,
    restTargetSeconds: source.restTargetSeconds,
    defaultRestSeconds: source.defaultRestSeconds,
    updatedAt: new Date().toISOString(),
  }
}

export function buildIdleWorkoutSnapshot(): WorkoutSnapshot {
  return {
    sessionId: null,
    title: '',
    activeStepIndex: 0,
    totalSteps: 0,
    currentStep: null,
    nextStepLabel: null,
    exercises: [],
    isResting: false,
    restSecondsLeft: 0,
    restTargetSeconds: 0,
    defaultRestSeconds: 90,
    updatedAt: new Date().toISOString(),
  }
}

export function encodeWorkoutSnapshot(snapshot: WorkoutSnapshot) {
  return JSON.stringify(snapshot)
}

export function decodeWorkoutSnapshot(payload: string): WorkoutSnapshot {
  return JSON.parse(payload) as WorkoutSnapshot
}

export function encodeWatchCommand(command: WatchCommand) {
  return JSON.stringify(command)
}

export function decodeWatchCommand(payload: string): WatchCommand {
  const parsed = JSON.parse(payload) as WatchCommand

  if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
    throw new Error('Invalid watch command payload.')
  }

  return parsed
}

export function adjustWeightKg(current: number | null, delta: number) {
  const base = current ?? 0
  return Math.max(0, Math.round((base + delta) * 2) / 2)
}

export function adjustReps(current: number | null, delta: number) {
  const base = current ?? 0
  return Math.max(0, base + delta)
}

/**
 * RS-P1-04 : une commande de série est périmée si elle vise une autre séance ou si
 * l'exercice à cet index a changé (réordonnancement / suppression sur le téléphone).
 * Les commandes sans identifiants (anciennes montres) restent acceptées.
 */
export function isStaleWatchSetCommand(
  command: Pick<WatchCompleteStepCommand, 'exerciseIndex' | 'setIndex' | 'sessionId' | 'exerciseId'>,
  state: { startedAt: string | null; exercises: Array<{ exerciseId: string; sets: unknown[] }> },
) {
  if (!state.startedAt) return true
  if (command.sessionId != null && command.sessionId !== state.startedAt) return true
  const exercise = state.exercises[command.exerciseIndex]
  if (!exercise || command.setIndex < 0 || command.setIndex >= exercise.sets.length) return true
  return command.exerciseId != null && command.exerciseId !== exercise.exerciseId
}

const WATCH_SET_TYPES = new Set(['normal', 'warmup', 'failure'])

/**
 * P2-07 — la montre édite RPE et type de série : valeurs reçues bornées
 * (RPE 1–10 par pas de 0,5, sinon null ; type inconnu → normal).
 */
export function sanitizeWatchSetEdits(command: Pick<WatchCompleteStepCommand, 'rpe' | 'setType'>): {
  /** undefined : vieille montre sans RPE, valeur du téléphone conservée. */
  rpe: number | null | undefined
  setType: WatchCompleteStepCommand['setType']
} {
  const rpe = command.rpe
  const validRpe =
    typeof rpe === 'number' && Number.isFinite(rpe) && rpe >= 1 && rpe <= 10 && Number.isInteger(rpe * 2)
  return {
    rpe: rpe === undefined ? undefined : validRpe ? (rpe as number) : null,
    setType: WATCH_SET_TYPES.has(command.setType) ? command.setType : 'normal',
  }
}
