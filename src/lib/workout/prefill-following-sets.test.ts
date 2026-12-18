import { describe, expect, it } from 'vitest'

import type { ActiveSetDraft } from '@/lib/db/dexie'
import { prefillFollowingSets } from '@/lib/workout/prefill-following-sets'

function set(
  setIndex: number,
  patch: Partial<ActiveSetDraft> = {},
): ActiveSetDraft {
  return {
    setIndex,
    setType: 'normal',
    weightKg: null,
    reps: null,
    completedAt: null,
    ...patch,
  }
}

describe('prefillFollowingSets', () => {
  it('reporte charge et reps sur les séries suivantes vides', () => {
    const sets = [
      set(0, { weightKg: 60, reps: 8, completedAt: '2026-12-18T10:00:00Z' }),
      set(1),
      set(2),
    ]
    const result = prefillFollowingSets(sets, 0)
    expect(result.map((s) => [s.weightKg, s.reps])).toEqual([
      [60, 8],
      [60, 8],
      [60, 8],
    ])
  })

  it('ne remplace jamais une valeur saisie ou prescrite', () => {
    const sets = [
      set(0, { weightKg: 60, reps: 8, completedAt: 'x' }),
      set(1, { weightKg: 65 }),
      set(2, { reps: 5 }),
    ]
    const result = prefillFollowingSets(sets, 0)
    expect(result[1]).toMatchObject({ weightKg: 65, reps: 8 })
    expect(result[2]).toMatchObject({ weightKg: 60, reps: 5 })
  })

  it('ignore les séries précédentes, validées ou d’un autre genre', () => {
    const sets = [
      set(0),
      set(1, { setType: 'warmup', weightKg: 40, reps: 5, completedAt: 'x' }),
      set(2, { setType: 'warmup' }),
      set(3),
      set(4, { completedAt: 'y' }),
    ]
    const result = prefillFollowingSets(sets, 1)
    expect(result[0]).toMatchObject({ weightKg: null, reps: null })
    expect(result[2]).toMatchObject({ weightKg: 40, reps: 5 })
    expect(result[3]).toMatchObject({ weightKg: null, reps: null })
    expect(result[4]).toMatchObject({ weightKg: null, reps: null })
  })

  it('une série « à l’échec » est une série de travail comme « normale »', () => {
    const sets = [set(0, { weightKg: 50, reps: 10, completedAt: 'x' }), set(1, { setType: 'failure' })]
    expect(prefillFollowingSets(sets, 0)[1]).toMatchObject({ weightKg: 50, reps: 10 })
  })

  it('laisse vide la charge d’une série à %1RM', () => {
    const sets = [
      set(0, { weightKg: 80, reps: 5, completedAt: 'x' }),
      set(1, { targetPercent1rm: 80 }),
    ]
    expect(prefillFollowingSets(sets, 0)[1]).toMatchObject({ weightKg: null, reps: 5 })
  })

  it('ne change rien si la série validée est vide', () => {
    const sets = [set(0, { completedAt: 'x' }), set(1)]
    expect(prefillFollowingSets(sets, 0)).toEqual(sets)
  })
})
