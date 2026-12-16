import { describe, expect, it } from 'vitest'

import {
  bestEstimatedOneRepMaxByExercise,
  buildPercent1rmPrefillPatches,
  formatSetTargetHints,
  hasSetPrescription,
  normalizeTempoInput,
  parseOptionalNumber,
  sanitizeSetPrescription,
  validateSetPrescription,
  weightFromPercent1rm,
} from '@/lib/workout/set-prescription'
import { buildSetPrescriptionColumns } from '@/lib/workout/template-insert'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'
import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'

describe('formatSetTargetHints', () => {
  it('range chaque cible sous sa colonne', () => {
    expect(
      formatSetTargetHints({
        reps: 8,
        repsMax: 12,
        isAmrap: true,
        targetPercent1rm: 72.5,
        tempo: '3010',
        distanceM: 400,
      }),
    ).toEqual({
      reps: '8–12 · AMRAP',
      weight: '72,5 % 1RM',
      extras: ['Tempo 3010', '400 m'],
    })
  })

  it('distance en km quand ronde, vide sans prescription', () => {
    expect(formatSetTargetHints({ distanceM: 2000 }).extras).toEqual(['2 km'])
    expect(formatSetTargetHints({ reps: 5 })).toEqual({ reps: null, weight: null, extras: [] })
    expect(formatSetTargetHints({ repsMax: 12 }).reps).toBe('≤ 12')
    expect(hasSetPrescription({ isAmrap: false, tempo: null })).toBe(false)
  })
})

describe('validation (CHECK SQL)', () => {
  it('signale les valeurs hors bornes', () => {
    const errors = validateSetPrescription({
      reps: 10,
      repsMax: 8,
      tempo: '31',
      targetPercent1rm: 150,
      distanceM: 0,
    })
    expect(Object.keys(errors).sort()).toEqual(
      ['distanceM', 'repsMax', 'targetPercent1rm', 'tempo'].sort(),
    )
    expect(validateSetPrescription({ reps: 8, repsMax: 12, tempo: '20X0' })).toEqual({})
  })

  it('normalise le tempo saisi', () => {
    expect(normalizeTempoInput('3-1-x-0')).toBe('31X0')
    expect(normalizeTempoInput('301055')).toBe('3010')
  })

  it("l'insert omet les valeurs invalides", () => {
    expect(sanitizeSetPrescription({ reps: 10, repsMax: 10, tempo: 'abc' })).toMatchObject({
      repsMax: null,
      tempo: null,
    })
    expect(
      buildSetPrescriptionColumns({ reps: 8, repsMax: 12, tempo: '3010', targetPercent1rm: 10 }),
    ).toEqual({ reps_max: 12, tempo: '3010' })
  })

  it('parse les champs numériques optionnels', () => {
    expect(parseOptionalNumber('')).toBeNull()
    expect(parseOptionalNumber('72,5')).toBe(72.5)
    expect(parseOptionalNumber('abc')).toBeNull()
  })
})

describe('préremplissage %1RM', () => {
  it('arrondit au pas de 2,5 kg', () => {
    expect(weightFromPercent1rm(120, 75)).toBe(90)
    expect(weightFromPercent1rm(101, 70)).toBe(70)
    expect(weightFromPercent1rm(0, 70)).toBeNull()
  })

  it('meilleur 1RM estimé hors échauffement et > 12 reps', () => {
    const map = bestEstimatedOneRepMaxByExercise([
      {
        workout_exercises: [
          {
            equipment: 'barbell',
            exercise: { id: 'squat' },
            sets: [
              { weight_kg: 100, reps: 5, set_type: 'normal' },
              { weight_kg: 140, reps: 3, set_type: 'warmup' },
              { weight_kg: 90, reps: 20, set_type: 'normal' },
            ],
          },
        ],
      },
    ])
    expect(map.get(exerciseInstanceKey('squat', 'barbell'))).toBeCloseTo(116.7, 1)
  })

  it('ne cible que les séries vides non validées', () => {
    const patches = buildPercent1rmPrefillPatches(
      [
        {
          exerciseId: 'squat',
          equipment: 'barbell',
          sets: [
            { setIndex: 0, weightKg: null, completedAt: null, targetPercent1rm: 75 },
            { setIndex: 1, weightKg: 80, completedAt: null, targetPercent1rm: 75 },
            { setIndex: 2, weightKg: null, completedAt: 'x', targetPercent1rm: 75 },
            { setIndex: 3, weightKg: null, completedAt: null },
          ],
        },
        { exerciseId: 'bench', sets: [{ setIndex: 0, weightKg: null, completedAt: null, targetPercent1rm: 80 }] },
      ],
      new Map([[exerciseInstanceKey('squat', 'barbell'), 120]]),
    )
    expect(patches).toEqual([{ exerciseIndex: 0, setIndex: 0, weightKg: 90 }])
  })

  it('ne suggère pas de charge haltères depuis un 1RM barre', () => {
    const oneRm = bestEstimatedOneRepMaxByExercise([
      {
        workout_exercises: [
          {
            equipment: 'barbell',
            exercise: { id: 'squat', equipment: 'barbell' },
            sets: [{ weight_kg: 100, reps: 5, set_type: 'normal' }],
          },
        ],
      },
    ])
    const patches = buildPercent1rmPrefillPatches(
      [
        {
          exerciseId: 'squat',
          equipment: 'dumbbell',
          sets: [{ setIndex: 0, weightKg: null, completedAt: null, targetPercent1rm: 75 }],
        },
      ],
      oneRm,
    )
    expect(patches).toEqual([])
  })
})

describe('templateExercisesToActive', () => {
  it('reporte notes et prescription dans la séance active', () => {
    const [active] = templateExercisesToActive([
      {
        exerciseId: 'squat',
        exerciseName: 'Squat',
        muscleGroup: null,
        equipment: null,
        supersetId: null,
        notes: 'Pause en bas',
        defaultRestSeconds: 90,
        sets: [
          {
            setIndex: 0,
            weightKg: null,
            reps: 8,
            restSeconds: 90,
            usesGlobalRest: true,
            repsMax: 12,
            tempo: '3010',
            targetPercent1rm: 70,
            isAmrap: false,
            distanceM: null,
          },
        ],
      },
    ])
    expect(active?.notes).toBe('Pause en bas')
    expect(active?.sets[0]).toMatchObject({ repsMax: 12, tempo: '3010', targetPercent1rm: 70 })
  })
})
