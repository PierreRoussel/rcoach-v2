import { describe, expect, it } from 'vitest'

import type { ActiveSetDraft } from '@/lib/db/dexie'
import {
  generateWarmupSets,
  insertGeneratedWarmups,
  isWarmupGeneratorEligible,
  resolveWarmupTargetKg,
} from '@/lib/workout/warmup-sets'

function set(partial: Partial<ActiveSetDraft>, setIndex = 0): ActiveSetDraft {
  return {
    setIndex,
    setType: 'normal',
    weightKg: null,
    reps: null,
    restSeconds: 90,
    completedAt: null,
    ...partial,
  }
}

describe('generateWarmupSets', () => {
  it('génère 40/60/80 % × 5/3/1 arrondis à 2,5 kg pour une barre', () => {
    expect(generateWarmupSets({ targetWeightKg: 100, equipment: 'barbell' })).toEqual([
      { setType: 'warmup', weightKg: 40, reps: 5 },
      { setType: 'warmup', weightKg: 60, reps: 3 },
      { setType: 'warmup', weightKg: 80, reps: 1 },
    ])
    expect(generateWarmupSets({ targetWeightKg: 87.5, equipment: 'barbell' }).map((s) => s.weightKg)).toEqual([
      35, 52.5, 70,
    ])
  })

  it('saute les étapes sous la barre vide (20 kg)', () => {
    expect(generateWarmupSets({ targetWeightKg: 40, equipment: 'barbell' })).toEqual([
      { setType: 'warmup', weightKg: 25, reps: 3 },
      { setType: 'warmup', weightKg: 32.5, reps: 1 },
    ])
    expect(generateWarmupSets({ targetWeightKg: 20, equipment: 'barbell' })).toEqual([])
  })

  it('arrondit au kilo pour les haltères', () => {
    expect(generateWarmupSets({ targetWeightKg: 36, equipment: 'dumbbell' }).map((s) => s.weightKg)).toEqual([
      22, 29,
    ])
  })

  it('ne génère rien pour une cible invalide', () => {
    expect(generateWarmupSets({ targetWeightKg: 0 })).toEqual([])
    expect(generateWarmupSets({ targetWeightKg: Number.NaN })).toEqual([])
  })
})

describe('resolveWarmupTargetKg', () => {
  it('prend la 1re série de travail chargée', () => {
    expect(
      resolveWarmupTargetKg([
        set({ setType: 'warmup', weightKg: 40 }),
        set({ weightKg: null }),
        set({ weightKg: 80 }),
        set({ weightKg: 85 }),
      ]),
    ).toBe(80)
    expect(resolveWarmupTargetKg([set({ weightKg: null })])).toBeNull()
  })
})

describe('insertGeneratedWarmups', () => {
  it('insère les échauffements avant les séries de travail', () => {
    const result = insertGeneratedWarmups([set({ weightKg: 80, reps: 5 }, 0), set({ weightKg: 80, reps: 5 }, 1)], {
      equipment: 'barbell',
      restSeconds: 60,
    })
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.generatedCount).toBe(3)
    expect(result.sets.map((s) => [s.setIndex, s.setType, s.weightKg, s.reps])).toEqual([
      [0, 'warmup', 32.5, 5],
      [1, 'warmup', 47.5, 3],
      [2, 'warmup', 65, 1],
      [3, 'normal', 80, 5],
      [4, 'normal', 80, 5],
    ])
    expect(result.sets[0]!.restSeconds).toBe(60)
  })

  it('garde les échauffements validés et remplace les autres', () => {
    const done = '2026-12-17T10:00:00.000Z'
    const result = insertGeneratedWarmups(
      [
        set({ setType: 'warmup', weightKg: 20, reps: 10, completedAt: done }, 0),
        set({ setType: 'warmup', weightKg: 50, reps: 2 }, 1),
        set({ weightKg: 100, reps: 3 }, 2),
      ],
      { equipment: 'barbell', restSeconds: 60 },
    )
    expect(result.status).toBe('ok')
    if (result.status !== 'ok') return
    expect(result.sets.map((s) => [s.setType, s.weightKg, Boolean(s.completedAt)])).toEqual([
      ['warmup', 20, true],
      ['warmup', 40, false],
      ['warmup', 60, false],
      ['warmup', 80, false],
      ['normal', 100, false],
    ])
  })

  it('refuse sans cible, avec une charge trop légère ou si le travail a commencé', () => {
    expect(insertGeneratedWarmups([set({})], { restSeconds: 60 }).status).toBe('no_target')
    expect(insertGeneratedWarmups([set({ weightKg: 20 })], { restSeconds: 60 }).status).toBe('too_light')
    expect(
      insertGeneratedWarmups([set({ weightKg: 100, completedAt: '2026-12-17T10:00:00.000Z' })], {
        restSeconds: 60,
      }).status,
    ).toBe('already_started')
  })
})

describe('isWarmupGeneratorEligible', () => {
  it('réservé aux exercices chargés', () => {
    expect(isWarmupGeneratorEligible({ name: 'Squat', equipment: 'barbell' })).toBe(true)
    expect(isWarmupGeneratorEligible({ name: 'Tractions', equipment: 'bodyweight' })).toBe(false)
    expect(isWarmupGeneratorEligible({ name: 'Gainage', equipment: 'bodyweight', tracking_mode: 'timed' })).toBe(
      false,
    )
  })
})
