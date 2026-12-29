import type {
  SessionNotificationPlan,
  SessionNotificationStep,
} from '@rcoach/capacitor-session-notification'

import { formatWearPrescriptionLabel } from '@/lib/wear/workout-sync-protocol'
import { DEFAULT_HOLD_SECONDS, type ActiveExerciseEntry, type useActiveWorkoutStore } from '@/lib/workout/active-store'
import { isHoldCapableExercise } from '@/lib/workout/exercise-tracking'
import { prefillFollowingSets } from '@/lib/workout/prefill-following-sets'
import {
  buildCircuitSteps,
  findNextStepIndexAfter,
  getStepExerciseDisplayName,
  getStepRestSeconds,
  isStepCompleted,
  type CircuitStep,
} from '@/lib/workout/workout-circuit'

export type SessionNotificationSource = Pick<
  ReturnType<typeof useActiveWorkoutStore.getState>,
  | 'title'
  | 'startedAt'
  | 'sessionMode'
  | 'defaultRestSeconds'
  | 'exercises'
  | 'activeStepIndex'
  | 'lastCompletedStep'
  | 'isResting'
  | 'restEndsAt'
  | 'isHolding'
  | 'holdEndsAt'
  | 'holdTargetSeconds'
  | 'holdingStep'
>

function isHold(exercise: ActiveExerciseEntry) {
  return isHoldCapableExercise({
    name: exercise.exerciseName,
    equipment: exercise.equipment ?? null,
    tracking_mode: exercise.trackingMode,
  })
}

/** « Série 2/4 · 80 kg × 8 » */
export function describeNotificationSet(exercise: ActiveExerciseEntry, setIndex: number): string {
  const set = exercise.sets[setIndex]
  const parts = [`Série ${setIndex + 1}/${exercise.sets.length}`]
  if (!set) return parts[0]!
  const weight = set.weightKg ? `${set.weightKg.toLocaleString('fr-FR')} kg` : null
  const amount =
    isHold(exercise)
      ? `${set.durationSeconds ?? DEFAULT_HOLD_SECONDS} s`
      : set.reps != null
        ? weight
          ? String(set.reps)
          : `${set.reps} reps`
        : null
  const values = [weight, amount].filter(Boolean).join(' × ')
  const label = amount ? values : (formatWearPrescriptionLabel(set) ?? values)
  if (label) parts.push(label)
  return parts.join(' · ')
}

/**
 * Déroulé des séries restantes, dans l'ordre exact de `completeStep` : la notification
 * l'applique seule quand la WebView est figée ou l'app fermée.
 */
function buildSteps(source: SessionNotificationSource, first: CircuitStep): SessionNotificationStep[] {
  const steps = buildCircuitSteps(source.exercises)
  let exercises = source.exercises
  let current: CircuitStep | null = first
  const result: SessionNotificationStep[] = []

  while (current && result.length < steps.length) {
    const step: CircuitStep = current
    const exercise = exercises[step.exerciseIndex]!
    const title = getStepExerciseDisplayName(exercises, step) ?? exercise.exerciseName
    const detail = describeNotificationSet(exercise, step.setIndex)
    const holdSeconds = isHold(exercise)
      ? (exercise.sets[step.setIndex]?.durationSeconds ?? DEFAULT_HOLD_SECONDS)
      : null

    exercises = exercises.map((entry, index) =>
      index === step.exerciseIndex
        ? {
            ...entry,
            sets: prefillFollowingSets(
              entry.sets.map((set) =>
                set.setIndex === step.setIndex ? { ...set, completedAt: 'simulé' } : set,
              ),
              step.setIndex,
            ),
          }
        : entry,
    )
    const nextIndex = findNextStepIndexAfter(steps, exercises, step)
    const next = nextIndex != null ? (steps[nextIndex] ?? null) : null
    result.push({
      exerciseIndex: step.exerciseIndex,
      setIndex: step.setIndex,
      exerciseId: exercise.exerciseId,
      title,
      detail,
      restSeconds: Math.max(
        0,
        Math.round(getStepRestSeconds(exercises, step, next, source.defaultRestSeconds)),
      ),
      holdSeconds: holdSeconds != null ? Math.max(1, Math.round(holdSeconds)) : null,
    })
    current = next
  }

  return result
}

export function buildSessionNotificationPlan(
  source: SessionNotificationSource,
): SessionNotificationPlan | null {
  if (!source.startedAt) return null

  const base: SessionNotificationPlan = {
    sessionId: source.startedAt,
    title: source.title || 'Séance en cours',
    phase: 'info',
    endsAt: null,
    holdSeconds: null,
    infoText: null,
    steps: [],
  }

  if (source.sessionMode === 'emom') {
    // Le chrono EMOM est tenu par l'app et s'arrête en arrière-plan : pas de décompte trompeur.
    return { ...base, infoText: 'EMOM en cours. Touchez pour revenir au chrono.' }
  }

  const steps = buildCircuitSteps(source.exercises)
  if (steps.length === 0) {
    return { ...base, infoText: 'Séance en cours. Touchez pour ajouter un exercice.' }
  }

  const nextIndex = findNextStepIndexAfter(steps, source.exercises, source.lastCompletedStep)
  const next = nextIndex != null ? (steps[nextIndex] ?? null) : null
  if (!next) return { ...base, phase: 'done' }

  if (source.isHolding && source.holdingStep && source.holdEndsAt != null) {
    return {
      ...base,
      phase: 'hold',
      endsAt: source.holdEndsAt,
      holdSeconds: source.holdTargetSeconds,
      steps: buildSteps(source, source.holdingStep),
    }
  }

  if (source.isResting && source.restEndsAt != null) {
    return { ...base, phase: 'rest', endsAt: source.restEndsAt, steps: buildSteps(source, next) }
  }

  const active = steps[source.activeStepIndex]
  const current = active && !isStepCompleted(source.exercises, active) ? active : next
  return { ...base, phase: 'ready', steps: buildSteps(source, current) }
}
