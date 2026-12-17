import { describe, expect, it } from 'vitest'

import {
  isStaleWatchSetCommand,
  adjustReps,
  adjustWeightKg,
  buildIdleWorkoutSnapshot,
  buildWorkoutSnapshot,
  decodeWatchCommand,
  decodeWorkoutSnapshot,
  encodeWatchCommand,
  encodeWorkoutSnapshot,
  formatWearPrescriptionLabel,
  getSuggestedSetValues,
  sanitizeWatchSetEdits,
} from '@/lib/wear/workout-sync-protocol'

describe('workout-sync-protocol', () => {
  it('builds snapshot from active workout state', () => {
    const snapshot = buildWorkoutSnapshot(
      {
        title: 'Fullbody A',
        startedAt: '2026-06-10T16:00:00.000Z',
        defaultRestSeconds: 90,
        activeStepIndex: 1,
        isResting: true,
        restSecondsLeft: 45,
        restTargetSeconds: 60,
        exercises: [
          {
            exerciseId: 'ex-1',
            exerciseName: 'Squat',
            sets: [
              {
                setIndex: 0,
                weightKg: 60,
                reps: 8,
                completedAt: '2026-06-10T16:01:00.000Z',
              },
              { setIndex: 1, weightKg: 62.5, reps: 8, completedAt: null },
            ],
          },
        ],
      },
      {
        steps: [
          { exerciseIndex: 0, setIndex: 0 },
          { exerciseIndex: 0, setIndex: 1 },
        ],
        currentStep: { exerciseIndex: 0, setIndex: 1 },
        nextStepLabel: null,
      },
    )

    expect(snapshot.sessionId).toBe('2026-06-10T16:00:00.000Z')
    expect(snapshot.currentStep?.setNumber).toBe(2)
    expect(snapshot.currentStep?.totalSets).toBe(2)
    expect(snapshot.currentStep?.previousSet).toEqual({ weightKg: 60, reps: 8 })
    expect(snapshot.exercises[0]?.completedSetsCount).toBe(1)
    expect(snapshot.restTargetSeconds).toBe(60)
    expect(snapshot.currentStep?.prescriptionLabel).toBeNull()
  })

  it('envoie les consignes de la série courante à la montre', () => {
    const snapshot = buildWorkoutSnapshot(
      {
        title: 'Force',
        startedAt: '2026-06-10T16:00:00.000Z',
        defaultRestSeconds: 90,
        activeStepIndex: 0,
        isResting: false,
        restSecondsLeft: 0,
        restTargetSeconds: 0,
        exercises: [
          {
            exerciseId: 'ex-1',
            exerciseName: 'Squat',
            sets: [
              { setIndex: 0, weightKg: 100, reps: 8, repsMax: 12, tempo: '3010', isAmrap: true },
            ],
          },
        ],
      },
      { steps: [{ exerciseIndex: 0, setIndex: 0 }] },
    )
    expect(snapshot.currentStep?.prescriptionLabel).toBe('8–12 · AMRAP · Tempo 3010')
  })

  it('formatWearPrescriptionLabel : null sans consigne', () => {
    expect(formatWearPrescriptionLabel(null)).toBeNull()
    expect(formatWearPrescriptionLabel({ reps: 5 })).toBeNull()
    expect(formatWearPrescriptionLabel({ targetPercent1rm: 75, distanceM: 400 })).toBe('75 % 1RM · 400 m')
  })

  it('round-trips snapshot encoding', () => {
    const snapshot = buildIdleWorkoutSnapshot()
    expect(decodeWorkoutSnapshot(encodeWorkoutSnapshot(snapshot))).toEqual(snapshot)
  })

  it('round-trips watch commands', () => {
    const command = {
      type: 'completeStep' as const,
      exerciseIndex: 0,
      setIndex: 1,
      weightKg: 50,
      reps: 10,
      setType: 'normal' as const,
    }

    expect(decodeWatchCommand(encodeWatchCommand(command))).toEqual(command)
  })

  it('reads planned set values for suggestions', () => {
    expect(
      getSuggestedSetValues(
        [
          { weightKg: 60, reps: 8, completedAt: 'x' },
          { weightKg: 62.5, reps: 8, completedAt: null },
        ],
        1,
      ),
    ).toEqual({ weightKg: 62.5, reps: 8, rpe: null })
  })

  it('adjusts weight and reps for watch controls', () => {
    expect(adjustWeightKg(60, 2.5)).toBe(62.5)
    expect(adjustReps(8, 1)).toBe(9)
  })
})

describe('isStaleWatchSetCommand (RS-P1-04)', () => {
  const state = {
    startedAt: '2026-12-16T10:00:00Z',
    exercises: [
      { exerciseId: 'squat', sets: [{}, {}] },
      { exerciseId: 'bench', sets: [{}] },
    ],
  }
  const command = { exerciseIndex: 0, setIndex: 1, sessionId: state.startedAt, exerciseId: 'squat' }

  it('accepte une commande à jour ou sans identifiants (ancienne montre)', () => {
    expect(isStaleWatchSetCommand(command, state)).toBe(false)
    expect(isStaleWatchSetCommand({ exerciseIndex: 0, setIndex: 0 }, state)).toBe(false)
  })

  it('rejette une commande d’une autre séance ou après réordonnancement', () => {
    expect(isStaleWatchSetCommand({ ...command, sessionId: 'old' }, state)).toBe(true)
    expect(isStaleWatchSetCommand({ ...command, exerciseId: 'bench' }, state)).toBe(true)
    expect(isStaleWatchSetCommand({ ...command, setIndex: 5 }, state)).toBe(true)
    expect(isStaleWatchSetCommand(command, { ...state, startedAt: null })).toBe(true)
  })
})

describe('sanitizeWatchSetEdits (P2-07)', () => {
  it('borne le RPE et le type de série envoyés par la montre', () => {
    expect(sanitizeWatchSetEdits({ rpe: 8.5, setType: 'failure' })).toEqual({ rpe: 8.5, setType: 'failure' })
    expect(sanitizeWatchSetEdits({ rpe: 8.3, setType: 'normal' }).rpe).toBeNull()
    expect(sanitizeWatchSetEdits({ rpe: 12, setType: 'normal' }).rpe).toBeNull()
    expect(sanitizeWatchSetEdits({ rpe: null, setType: 'normal' }).rpe).toBeNull()
    expect(sanitizeWatchSetEdits({ setType: 'normal' }).rpe).toBeUndefined()
    expect(sanitizeWatchSetEdits({ rpe: 7, setType: 'drop' as 'normal' }).setType).toBe('normal')
  })
})
