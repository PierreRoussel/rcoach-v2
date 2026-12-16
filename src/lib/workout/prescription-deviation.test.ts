import { describe, expect, it } from 'vitest'

import { stripDeviationFields } from '@/lib/graphql/sync-queue'
import {
  deviationReasonLabel,
  findSkippedPrescribedExercises,
  prefillWithLastLoads,
  summarizePrescribedSets,
} from '@/lib/workout/prescription-deviation'

const set = (weightKg: number | null, reps: number | null, setType = 'normal') => ({
  setType,
  weightKg,
  reps,
  restSeconds: 90,
  durationSeconds: null,
  targetRpe: null,
})

describe('summarizePrescribedSets', () => {
  it('regroupe les séries identiques, ignore l’échauffement', () => {
    expect(
      summarizePrescribedSets([set(40, 10, 'warmup'), set(80, 8), set(80, 8), set(80, 8), set(70, 10)]),
    ).toBe('3 × 80 kg × 8 · 1 × 70 kg × 10')
  })
})

describe('findSkippedPrescribedExercises', () => {
  it('un remplacement compte comme fait, un absent est sauté', () => {
    expect(
      findSkippedPrescribedExercises(
        [{ exerciseId: 'squat' }, { exerciseId: 'bench' }, { exerciseId: 'row' }],
        [
          { exerciseId: 'leg-press', prescribedExerciseId: 'squat' },
          { exerciseId: 'bench' },
        ],
      ),
    ).toEqual(['row'])
  })

  it('apparie en multiset', () => {
    expect(
      findSkippedPrescribedExercises(
        [{ exerciseId: 'a' }, { exerciseId: 'a' }],
        [{ exerciseId: 'a' }],
      ),
    ).toEqual(['a'])
  })
})

describe('prefillWithLastLoads', () => {
  it('reprend la dernière charge réelle seulement si elle dépasse la prescription', () => {
    const lines = [
      {
        exerciseId: 'squat',
        sets: [
          { setIndex: 0, setType: 'warmup', weightKg: 40 },
          { setIndex: 1, setType: 'normal', weightKg: 80 },
          { setIndex: 2, setType: 'normal', weightKg: 80 },
        ],
      },
      { exerciseId: 'bench', sets: [{ setIndex: 0, setType: 'normal', weightKg: 60 }] },
    ]
    const result = prefillWithLastLoads(lines, [
      { exerciseId: 'squat', sets: [{ setIndex: 0, weightKg: 85 }, { setIndex: 1, weightKg: 75 }] },
      { exerciseId: 'bench', sets: [{ setIndex: 0, weightKg: 55 }] },
    ])
    expect(result[0].sets.map((s) => s.weightKg)).toEqual([40, 85, 80])
    expect(result[1].sets[0].weightKg).toBe(60)
  })
})

describe('stripDeviationFields', () => {
  it('retire les colonnes d’écart et les lignes sautées', () => {
    const object = {
      title: 'x',
      workout_exercises: {
        data: [
          { exercise_id: 'a', prescribed_exercise_id: 'b', deviation_reason: 'douleur' },
          { exercise_id: 'c', skipped: true },
        ],
      },
    }
    expect(stripDeviationFields(object).workout_exercises.data).toEqual([{ exercise_id: 'a' }])
  })
})

it('libellé de raison', () => {
  expect(deviationReasonLabel('douleur')).toBe('Douleur')
  expect(deviationReasonLabel(null)).toBeNull()
})
