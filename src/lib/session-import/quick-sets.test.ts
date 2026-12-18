import { describe, expect, it } from 'vitest'

import { parseQuickSetScheme } from './quick-sets'

function summary(raw: string) {
  return parseQuickSetScheme(raw, 90)?.map((set) => ({
    setIndex: set.setIndex,
    reps: set.reps,
    repsMax: set.repsMax,
    weightKg: set.weightKg,
    targetRpe: set.targetRpe,
  }))
}

describe('parseQuickSetScheme', () => {
  it('crée N séries identiques depuis « séries × reps »', () => {
    for (const raw of ['4x8', '4 x 8', '4×8', '4X8']) {
      expect(summary(raw)).toEqual(
        [0, 1, 2, 3].map((setIndex) => ({
          setIndex,
          reps: 8,
          repsMax: null,
          weightKg: null,
          targetRpe: null,
        })),
      )
    }
  })

  it('comprend fourchette, charge et RPE cible', () => {
    expect(summary('4×8-12')?.[0]).toMatchObject({ reps: 8, repsMax: 12 })
    expect(summary('5x5 100kg')).toHaveLength(5)
    expect(summary('5x5 100kg')?.[4]).toMatchObject({ reps: 5, weightKg: 100 })
    expect(summary('3x10 @ 60')?.[0]).toMatchObject({ reps: 10, weightKg: 60 })
    expect(summary('3x12 rpe 8')?.[0]).toMatchObject({ reps: 12, targetRpe: 8 })
  })

  it('enchaîne plusieurs groupes', () => {
    expect(summary('4x8, 2x5')?.map((set) => set.reps)).toEqual([8, 8, 8, 8, 5, 5])
  })

  it('applique le repos par défaut de l’exercice', () => {
    const sets = parseQuickSetScheme('3x10', 120)!
    expect(sets.every((set) => set.restSeconds === 120 && set.usesGlobalRest)).toBe(true)
  })

  it('refuse une saisie non comprise', () => {
    for (const raw of ['', 'abc', '4x', '0x8', 'squat 4x8']) {
      expect(parseQuickSetScheme(raw, 90)).toBeNull()
    }
  })
})
