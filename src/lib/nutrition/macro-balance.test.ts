import { describe, expect, it } from 'vitest'

import {
  formatMacroBalanceSentence,
  formatMacroBalanceShort,
  resolveMacroBalance,
} from '@/lib/nutrition/macro-balance'

describe('resolveMacroBalance', () => {
  it('reste arrondi au gramme', () => {
    expect(resolveMacroBalance(178.4, 220)).toEqual({ kind: 'remaining', grams: 42 })
  })

  it('dépassement arrondi au gramme', () => {
    expect(resolveMacroBalance(232.2, 220)).toEqual({ kind: 'over', grams: 12 })
  })

  it('objectif atteint à moins d’un demi-gramme près', () => {
    expect(resolveMacroBalance(219.7, 220)).toEqual({ kind: 'reached' })
    expect(resolveMacroBalance(220.3, 220)).toEqual({ kind: 'reached' })
  })

  it('pas de cible : rien à afficher', () => {
    expect(resolveMacroBalance(10, 0)).toEqual({ kind: 'none' })
    expect(resolveMacroBalance(10, Number.NaN)).toEqual({ kind: 'none' })
  })

  it('valeur consommée invalide traitée comme 0', () => {
    expect(resolveMacroBalance(Number.NaN, 98)).toEqual({ kind: 'remaining', grams: 98 })
  })
})

describe('libellés', () => {
  it('court', () => {
    expect(formatMacroBalanceShort({ kind: 'remaining', grams: 42 })).toBe('Reste 42 g')
    expect(formatMacroBalanceShort({ kind: 'over', grams: 12 })).toBe('12 g en trop')
    expect(formatMacroBalanceShort({ kind: 'reached' })).toBe('Objectif atteint')
    expect(formatMacroBalanceShort({ kind: 'none' })).toBeNull()
  })

  it('phrase complète avec le macro', () => {
    expect(formatMacroBalanceSentence('protein', { kind: 'remaining', grams: 42 })).toBe(
      'Il vous reste 42 g de protéines.',
    )
    expect(formatMacroBalanceSentence('carbs', { kind: 'over', grams: 12 })).toBe(
      "12 g de glucides au-dessus de l'objectif.",
    )
    expect(formatMacroBalanceSentence('fat', { kind: 'reached' })).toBe('Objectif de lipides atteint.')
    expect(formatMacroBalanceSentence('fat', { kind: 'none' })).toBeNull()
  })
})
