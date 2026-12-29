import { describe, expect, it } from 'vitest'

import type { ActiveSet } from '@/lib/workout/active-store'
import { setAnnouncement, spokenName, spokenPrescription } from '@/lib/workout/set-announcement'

const set = (values: Partial<ActiveSet>) => ({ setIndex: 0, setType: 'normal', ...values }) as ActiveSet
const bench = { name: 'Développé couché', kind: 'strength', setCount: 3, sameExercise: false } as unknown as Parameters<typeof setAnnouncement>[0]

describe('annonce vocale d’une série', () => {
  it('dit le nom puis la prescription', () => {
    expect(setAnnouncement({ ...bench, set: set({ weightKg: 60, reps: 10 }) })).toBe('Maintenant, Développé couché, 60 kilos pour 10 répétitions !')
  })
  it('ne répète pas le nom sur les séries suivantes', () => {
    expect(setAnnouncement({ ...bench, sameExercise: true, set: set({ setIndex: 1, weightKg: 62.5, reps: 1 }) })).toBe('Série 2, 62,5 kilos pour 1 répétition !')
    expect(setAnnouncement({ ...bench, sameExercise: true, set: set({ setIndex: 2, weightKg: 60, reps: 8 }) })).toBe('Dernière série, 60 kilos pour 8 répétitions !')
  })
  it('tait un chiffre non prévu', () => {
    expect(setAnnouncement({ ...bench, set: set({ reps: 10 }) })).toBe('Maintenant, Développé couché, 10 répétitions !')
    expect(setAnnouncement({ ...bench, set: set({}) })).toBe('Maintenant, Développé couché !')
  })
  it('gère maximum, lest, durée et échauffement', () => {
    expect(spokenPrescription(set({ weightKg: 40, isAmrap: true }), bench.kind)).toBe('40 kilos, le plus de répétitions possible')
    expect(spokenPrescription(set({ weightKg: 10, reps: 5 }), 'bodyweight')).toBe('10 kilos de lest pour 5 répétitions')
    expect(spokenPrescription(set({ durationSeconds: 45 }), 'timed')).toBe('45 secondes')
    expect(spokenPrescription(set({ durationSeconds: 90 }), 'timed')).toBe('1 minute 30')
    expect(setAnnouncement({ ...bench, set: set({ setType: 'warmup', weightKg: 20, reps: 10 }) })).toContain('échauffement, 20 kilos')
  })
  it('nettoie les noms du catalogue', () => {
    expect(spokenName('Pompes | Inclinées')).toBe('Pompes, Inclinées')
    expect(spokenName('Shrug assis (trapèzes moyens)')).toBe('Shrug assis')
  })
})
