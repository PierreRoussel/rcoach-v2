import { describe, expect, it } from 'vitest'

import {
  pickLastExercisePerformanceRow,
  resolveHistoricalLineEquipment,
} from '@/lib/workout/last-exercise-performance'

describe('resolveHistoricalLineEquipment', () => {
  it('préfère l’équipement d’instance', () => {
    expect(
      resolveHistoricalLineEquipment({
        equipment: 'dumbbell',
        exercise: { equipment: 'barbell' },
      }),
    ).toBe('dumbbell')
  })

  it('retombe sur le catalogue si la ligne n’a pas d’équipement', () => {
    expect(
      resolveHistoricalLineEquipment({
        equipment: null,
        exercise: { equipment: 'Cable' },
      }),
    ).toBe('cable')
  })
})

describe('pickLastExercisePerformanceRow', () => {
  const barbell = {
    equipment: 'barbell',
    exercise: { equipment: 'barbell' },
    id: 'bb',
  }
  const dumbbell = {
    equipment: 'dumbbell',
    exercise: { equipment: 'barbell' },
    id: 'db',
  }
  const legacy = {
    equipment: null,
    exercise: { equipment: 'barbell' },
    id: 'legacy',
  }

  it('sans filtre équipement, prend la première ligne (plus récente)', () => {
    expect(pickLastExercisePerformanceRow([dumbbell, barbell], null)?.id).toBe(
      'db',
    )
  })

  it('filtre sur le même appareil même si le défaut catalogue diffère', () => {
    expect(
      pickLastExercisePerformanceRow([dumbbell, barbell], 'dumbbell')?.id,
    ).toBe('db')
    expect(
      pickLastExercisePerformanceRow([dumbbell, barbell], 'barbell')?.id,
    ).toBe('bb')
  })

  it('normalise la casse / alias avant comparaison', () => {
    expect(
      pickLastExercisePerformanceRow(
        [{ equipment: 'Barbell', exercise: { equipment: 'other' }, id: '1' }],
        'barbell',
      )?.id,
    ).toBe('1')
  })

  it('en historique sans équipement de ligne, ne prétend pas « première fois »', () => {
    expect(pickLastExercisePerformanceRow([legacy], 'barbell')?.id).toBe(
      'legacy',
    )
  })

  it('ne mélange pas les appareils quand l’historique a des lignes équipées', () => {
    expect(
      pickLastExercisePerformanceRow([dumbbell, barbell], 'machine'),
    ).toBeNull()
  })

  it('retombe sur exercise.equipment pour matcher une ligne sans equipment', () => {
    expect(
      pickLastExercisePerformanceRow(
        [
          { equipment: null, exercise: { equipment: 'dumbbell' }, id: 'a' },
          { equipment: 'barbell', exercise: { equipment: 'barbell' }, id: 'b' },
        ],
        'dumbbell',
      )?.id,
    ).toBe('a')
  })
})
