import { describe, expect, it } from 'vitest'

import {
  boundDurationSeconds,
  parseRepsInput,
  parseRpeInput,
  parseWeightInput,
} from './set-input-bounds'

describe('bornes de saisie des séries (RS-P1-06)', () => {
  it('poids : virgule, décimales, négatif, énorme', () => {
    expect(parseWeightInput('82,5')).toEqual({ value: 82.5, error: null })
    expect(parseWeightInput('80.')).toEqual({ value: 80, error: null })
    expect(parseWeightInput('')).toEqual({ value: null, error: null })
    expect(parseWeightInput('-5').error).toBe('Poids négatif impossible.')
    expect(parseWeightInput('10000').error).toContain('9999.99')
    expect(parseWeightInput('9999.99').value).toBe(9999.99)
    expect(parseWeightInput('10.125').error).toBe('2 décimales maximum.')
    expect(parseWeightInput('abc').error).toBe('Poids invalide.')
  })

  it('reps : entiers 0–999', () => {
    expect(parseRepsInput('12').value).toBe(12)
    expect(parseRepsInput('8.5').error).not.toBeNull()
    expect(parseRepsInput('1000').error).not.toBeNull()
    expect(parseRepsInput('-1').error).not.toBeNull()
  })

  it('RPE : 1–10 par demi-points', () => {
    expect(parseRpeInput('7,5').value).toBe(7.5)
    expect(parseRpeInput('0').error).not.toBeNull()
    expect(parseRpeInput('11').error).not.toBeNull()
    expect(parseRpeInput('7.3').error).not.toBeNull()
  })

  it('durée bornée à 10 h', () => {
    expect(boundDurationSeconds(36_000).value).toBe(36_000)
    expect(boundDurationSeconds(36_001).error).toBe('Maximum 10 h.')
  })
})
