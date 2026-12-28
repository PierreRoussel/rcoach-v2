import { describe, expect, it } from 'vitest'
import { ADJUST, adjustEmomTarget, adjustLoad, adjustSets, type AdjustKind, type PlannedSet } from './adjust-session'

const bar = { kind: 'weighted', equipment: 'barbell' } as const
const db = { kind: 'weighted', equipment: 'dumbbell' } as const

describe('adjustLoad', () => {
  it('garde les exemples de la spec', () => {
    expect(adjustLoad(60, 0.9, 'barbell')).toBe(52.5)
    expect(adjustLoad(12, 0.9, 'dumbbell')).toBe(10)
  })
  it('ne monte jamais et ne baisse jamais de plus du double', () => {
    for (let w = 0.5; w <= 300; w += 0.25) for (const q of ['barbell', 'Barbell', 'dumbbell', 'cable', null])
      for (const { load } of Object.values(ADJUST)) for (const b of [15, 20]) {
        const n = adjustLoad(w, load, q, b)
        if (n != null) { expect(n).toBeLessThan(w); expect((w - n) / w).toBeLessThanOrEqual(2 * (1 - load) + 1e-6) }
      }
  })
})

describe('adjustSets', () => {
  it('barre vide : la séance allégée est réellement plus légère', () =>
    expect(adjustSets([{ weightKg: 20, reps: 10 }], 'light', bar)).toMatchObject([{ weightKg: 20, reps: 9 }]))
  it('barre de 15 kg retenue', () =>
    expect(adjustSets([{ weightKg: 20, reps: 10 }], 'light', { ...bar, barKg: 15 })).toMatchObject([{ weightKg: 17.5, reps: 10 }]))
  it('haltères de 2 kg : pas de baisse de moitié', () => {
    expect(adjustSets([{ weightKg: 2, reps: 12 }], 'light', db)).toMatchObject([{ weightKg: 2, reps: 10 }])
    expect(adjustSets([{ weightKg: 4, reps: 12 }], 'easy', db)).toMatchObject([{ weightKg: 3, reps: 12 }])
  })
  it('charge non renseignée : séries inchangées', () =>
    expect(adjustSets([{ weightKg: null, reps: 10 }], 'light', bar)).toEqual([{ weightKg: null, reps: 10 }]))
  it('série en % du 1RM sans charge : le pourcentage baisse', () =>
    expect(adjustSets([{ weightKg: null, reps: 5, targetPercent1rm: 80 }], 'light', bar)).toMatchObject([{ weightKg: null, reps: 5, targetPercent1rm: 72 }]))
  it('poids du corps : reps réduites, lest inchangé', () =>
    expect(adjustSets([{ weightKg: 10, reps: 8 }], 'light', { kind: 'bodyweight' })).toMatchObject([{ weightKg: 10, reps: 7 }]))
  it('fourchette et cibles restent cohérentes', () => {
    expect(adjustSets([{ weightKg: 80, reps: 8, repsMax: 10, targetPercent1rm: 80, targetRpe: 9 }], 'light', bar))
      .toEqual([{ weightKg: 70, reps: 8, repsMax: 10, targetPercent1rm: null, targetRpe: null }])
    expect(adjustSets([{ reps: 10, repsMax: 12 }], 'light', { kind: 'band' })).toMatchObject([{ reps: 9, repsMax: 10 }])
  })
  it('fourchette écrasée : la borne haute disparaît', () =>
    expect(adjustSets([{ reps: 1, repsMax: 2 }], 'light', { kind: 'bodyweight' })).toMatchObject([{ reps: 1, repsMax: null }]))
  it('durée : jamais plus longue, allure cardio conservée', () => {
    expect(adjustSets([{ durationSeconds: 3 }, { durationSeconds: 10 }, { durationSeconds: 45 }], 'light', { kind: 'timed' }).map((s) => s.durationSeconds)).toEqual([2, 9, 40])
    expect(adjustSets([{ durationSeconds: 1800, distanceKm: 5 }], 'light', { kind: 'cardio' })).toMatchObject([{ durationSeconds: 1620, distanceKm: 4.5 }])
  })
  it('douce : moitié arrondie au-dessus, échauffement gardé, index recalculés', () => {
    const sets: PlannedSet[] = [{ setIndex: 0, setType: 'warmup', weightKg: 24, reps: 5 }, ...[1, 2, 3].map((setIndex) => ({ setIndex, weightKg: 60, reps: 8 }))]
    expect(adjustSets(sets, 'easy', bar)).toMatchObject([{ setIndex: 0, weightKg: 20 }, { setIndex: 1, weightKg: 47.5 }, { setIndex: 2, weightKg: 47.5 }])
    expect(adjustSets(sets, 'easy', { ...bar, keepSetCount: true })).toHaveLength(4)
  })
  it('EMOM : les cibles de l’exercice sont ajustées', () =>
    expect(adjustEmomTarget({ targetReps: 10, targetWeightKg: 40 }, 'light', bar)).toEqual({ targetReps: 10, targetWeightKg: 35 }))
  it('aucune valeur ne dépasse le prévu, sans modifier l’entrée', () => {
    for (const kind of ['weighted', 'bodyweight', 'cardio', 'timed', 'loaded_timed', 'band'] as AdjustKind[])
      for (const level of ['light', 'easy'] as const) for (let v = 1; v <= 60; v++) {
        const set = Object.freeze({ weightKg: v / 2, reps: v, repsMax: v + 2, durationSeconds: v, distanceKm: v / 20, distanceM: v })
        const [n] = adjustSets([set], level, { kind, equipment: 'dumbbell' })
        for (const key of ['weightKg', 'reps', 'repsMax', 'durationSeconds', 'distanceKm', 'distanceM'] as const) expect(n![key]).toBeLessThanOrEqual(set[key])
      }
  })
})
