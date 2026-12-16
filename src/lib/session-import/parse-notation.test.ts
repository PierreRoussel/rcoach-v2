import { describe, expect, it } from 'vitest'

import {
  applyLoadsToSets,
  emptySet,
  expandSetsNotation,
  lbToKg,
  parseDistanceToMeters,
  parseDurationToSeconds,
  parseLoadSpec,
  parseRepsSpec,
  parseTempo,
} from '@/lib/session-import/parse-notation'

describe('expandSetsNotation', () => {
  it('développe 4x8 en 4 séries identiques', () => {
    expect(expandSetsNotation('4x8')).toEqual(
      Array.from({ length: 4 }, () => ({ reps: 8, repsMax: null, isAmrap: false })),
    )
  })

  it('gère les fourchettes 3x8-12', () => {
    expect(expandSetsNotation('3 x 8-12')).toEqual(
      Array.from({ length: 3 }, () => ({ reps: 8, repsMax: 12, isAmrap: false })),
    )
  })

  it('gère les pyramides 12/10/8/6', () => {
    expect(expandSetsNotation('12/10/8/6')?.map((spec) => spec.reps)).toEqual([12, 10, 8, 6])
  })

  it('gère « 3 séries de 10 »', () => {
    expect(expandSetsNotation('3 séries de 10')).toHaveLength(3)
  })

  it('gère 3xAMRAP', () => {
    expect(expandSetsNotation('3xAMRAP')?.every((spec) => spec.isAmrap)).toBe(true)
  })

  it('refuse le texte libre', () => {
    expect(expandSetsNotation('beaucoup')).toBeNull()
  })
})

describe('conversions', () => {
  it('convertit lb en kg arrondi à 0,5', () => {
    expect(lbToKg(225)).toBe(102)
    expect(parseLoadSpec('135 lbs')).toEqual({ weightKg: 61, unit: 'lb', percent1rm: null })
  })

  it('lit les pourcentages de 1RM', () => {
    expect(parseLoadSpec('75 %')).toEqual({ weightKg: null, unit: null, percent1rm: 75 })
  })

  it('lit les durées', () => {
    expect(parseDurationToSeconds('90s')).toBe(90)
    expect(parseDurationToSeconds("1'30")).toBe(90)
    expect(parseDurationToSeconds('2 min')).toBe(120)
    expect(parseDurationToSeconds('1:30')).toBe(90)
  })

  it('lit les distances', () => {
    expect(parseDistanceToMeters('500 m')).toBe(500)
    expect(parseDistanceToMeters('2 km')).toBe(2000)
    expect(parseDistanceToMeters('1 mile')).toBe(1609)
  })

  it('normalise le tempo', () => {
    expect(parseTempo('3-1-1-0')).toBe('3110')
    expect(parseTempo('20x0')).toBe('20X0')
    expect(parseTempo('31')).toBeNull()
  })

  it('lit les reps', () => {
    expect(parseRepsSpec('8 à 12')).toEqual({ reps: 8, repsMax: 12, isAmrap: false })
    expect(parseRepsSpec('max')).toEqual({ reps: null, repsMax: null, isAmrap: true })
  })
})

describe('applyLoadsToSets', () => {
  it('recopie la dernière charge et le signale', () => {
    const sets = Array.from({ length: 4 }, () => emptySet({ reps: 8 }))
    const loads = [60, 70, 80].map((kg) => ({ weightKg: kg, unit: 'kg' as const, percent1rm: null }))
    const result = applyLoadsToSets(sets, loads)
    expect(result.map((set) => set.weight_kg)).toEqual([60, 70, 80, 80])
    expect(result.map((set) => set.copied)).toEqual([false, false, false, true])
  })
})
