import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActiveSet } from '@/lib/workout/active-store'
import { missingField, needsEffort, readableSet, readSessionView, saveSessionView, setMetrics } from '@/lib/workout/session-view'

const set = (values: Partial<ActiveSet>) => ({ setIndex: 0, setType: 'normal', ...values }) as ActiveSet

describe('vue de séance', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('garde le choix par compte, complète par défaut', () => {
    saveSessionView('simple', 'a')
    expect(readSessionView('a')).toBe('simple')
    expect(readSessionView('b')).toBe('full')
  })

  it('affiche les chiffres prévus et repère celui qui manque', () => {
    expect(setMetrics(set({ weightKg: 62.5, reps: 8 }), 'weighted').map((metric) => metric.value)).toEqual(['62,5', '8'])
    expect(missingField(set({ reps: 8 }), 'weighted')).toBe('weightKg')
    expect(missingField(set({ weightKg: 60, reps: 8 }), 'weighted')).toBeNull()
    expect(missingField(set({ weightKg: 60, reps: 8, isAmrap: true }), 'weighted')).toBe('reps')
  })

  it('demande l’effort à la dernière série seulement, une fois', () => {
    const sets = [set({}), set({ setIndex: 1 })]
    expect(needsEffort(sets, sets[0]!)).toBe(false)
    expect(needsEffort(sets, sets[1]!)).toBe(true)
    expect(needsEffort(sets, set({ setIndex: 1, rpe: 8 }))).toBe(false)
  })

  it('réécrit la dernière performance', () => {
    expect(readableSet('10x62.5kg')).toBe('62,5 kg × 10')
    expect(readableSet('45 s')).toBe('45 s')
  })
})
