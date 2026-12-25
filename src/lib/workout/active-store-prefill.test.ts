import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/dexie', () => ({
  db: {
    activeDraft: {
      get: vi.fn(async () => undefined),
      put: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    },
  },
}))

vi.mock('@/lib/workout/rest-timer-audio', () => ({
  playRestCompleteBeep: vi.fn(),
  warmUpRestTimerAudio: vi.fn(),
}))

vi.mock('@/lib/workout/timer-haptics', () => ({
  notifyRestComplete: vi.fn(),
}))

import { buildWorkoutSnapshot } from '@/lib/wear/workout-sync-protocol'
import { buildCircuitSteps } from '@/lib/workout/workout-circuit'
import { useActiveWorkoutStore, type ActiveExerciseEntry } from '@/lib/workout/active-store'

function emptyExercise(setCount: number): ActiveExerciseEntry {
  return {
    exerciseId: 'ex-1',
    exerciseName: 'Développé couché',
    trackingMode: 'weighted',
    defaultRestSeconds: 60,
    sets: Array.from({ length: setCount }, (_, setIndex) => ({
      setIndex,
      setType: 'normal' as const,
      weightKg: null,
      reps: null,
      restSeconds: 60,
      completedAt: null,
    })),
  }
}

describe('active-store : pré-remplissage des séries suivantes', () => {
  beforeEach(() => {
    useActiveWorkoutStore.setState({ startedAt: null, exercises: [], lastCompletedStep: null })
  })

  it('valider une série reporte charge et reps sur les séries suivantes vides', async () => {
    await useActiveWorkoutStore
      .getState()
      .startWorkoutFromTemplate('Test', [emptyExercise(3)], 60)
    await useActiveWorkoutStore.getState().updatePlannedSet(0, 0, { weightKg: 60, reps: 8 })
    await useActiveWorkoutStore.getState().completeStep(0, 0)

    const sets = useActiveWorkoutStore.getState().exercises[0]!.sets
    expect(sets[1]).toMatchObject({ weightKg: 60, reps: 8, completedAt: null })
    expect(sets[2]).toMatchObject({ weightKg: 60, reps: 8, completedAt: null })
  })

  it('une modification de la série suivante est conservée à la validation suivante', async () => {
    await useActiveWorkoutStore
      .getState()
      .startWorkoutFromTemplate('Test', [emptyExercise(3)], 60)
    await useActiveWorkoutStore.getState().completeStep(0, 0, { weightKg: 60, reps: 8 })
    await useActiveWorkoutStore.getState().updatePlannedSet(0, 1, { weightKg: 62.5, reps: 6 })
    await useActiveWorkoutStore.getState().completeStep(0, 1)

    const sets = useActiveWorkoutStore.getState().exercises[0]!.sets
    expect(sets[1]).toMatchObject({ weightKg: 62.5, reps: 6 })
    // La série 3 avait déjà reçu 60 × 8 : on ne l'écrase pas.
    expect(sets[2]).toMatchObject({ weightKg: 60, reps: 8 })
  })
})

describe('active-store : lest', () => {
  it('une série validée depuis la montre garde son lest', async () => {
    const pullUps = {
      ...emptyExercise(2),
      exerciseName: 'Pull Up',
      equipment: 'bodyweight',
      trackingMode: null,
    }
    await useActiveWorkoutStore.getState().startWorkoutFromTemplate('Test', [pullUps], 60)
    await useActiveWorkoutStore.getState().updatePlannedSet(0, 0, { weightKg: 20, reps: 5 })

    const { exercises, title, startedAt } = useActiveWorkoutStore.getState()
    const snapshot = buildWorkoutSnapshot(
      {
        title,
        startedAt: startedAt!,
        defaultRestSeconds: 60,
        exercises,
        activeStepIndex: 0,
        isResting: false,
        restSecondsLeft: 0,
        restTargetSeconds: 0,
      },
      { steps: buildCircuitSteps(exercises), currentStep: { exerciseIndex: 0, setIndex: 0 }, nextStepLabel: null },
    )
    // La montre renvoie la charge reçue, avec les reps changées au poignet.
    await useActiveWorkoutStore
      .getState()
      .completeStep(0, 0, { weightKg: snapshot.currentStep!.weightKg, reps: 6 })

    expect(useActiveWorkoutStore.getState().exercises[0]!.sets[0]).toMatchObject({ weightKg: 20, reps: 6 })
  })
})
