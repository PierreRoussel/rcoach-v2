import { describe, expect, it } from 'vitest'

import {
  formatQuickAdjustStep,
  quickAdjustFields,
  stepSetValue,
  WEIGHT_STEP_KG,
} from '@/lib/workout/set-quick-adjust'

describe('set-quick-adjust', () => {
  it('pas de charge = une paire des plus petits disques', () => {
    expect(WEIGHT_STEP_KG).toBe(2.5)
    expect(formatQuickAdjustStep('weightKg')).toBe('2,5 kg')
    expect(formatQuickAdjustStep('reps')).toBe('1 rep')
  })

  it('ajoute ou retire un pas, arrondi au centième', () => {
    expect(stepSetValue('weightKg', 60, 1)).toBe(62.5)
    expect(stepSetValue('weightKg', 61.25, -1)).toBe(58.75)
    expect(stepSetValue('weightKg', 0.1 + 0.2, 1)).toBe(2.8)
    expect(stepSetValue('reps', 8, -1)).toBe(7)
  })

  it('borne à 0 et au maximum de saisie', () => {
    expect(stepSetValue('weightKg', 1, -1)).toBe(0)
    expect(stepSetValue('weightKg', 0, -1)).toBeNull()
    expect(stepSetValue('reps', 999, 1)).toBeNull()
  })

  it('champ vide : « + » part du pas, « − » ne fait rien', () => {
    expect(stepSetValue('weightKg', null, 1)).toBe(2.5)
    expect(stepSetValue('reps', undefined, 1)).toBe(1)
    expect(stepSetValue('weightKg', null, -1)).toBeNull()
  })

  it('champs proposés selon le suivi de l’exercice', () => {
    expect(quickAdjustFields('weighted')).toEqual(['weightKg', 'reps'])
    expect(quickAdjustFields('bodyweight')).toEqual(['reps'])
    expect(quickAdjustFields('bodyweight', true)).toEqual(['weightKg', 'reps'])
    expect(quickAdjustFields('loaded_timed')).toEqual(['weightKg'])
    expect(quickAdjustFields('timed')).toEqual([])
  })
})


