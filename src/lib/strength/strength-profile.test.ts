import { describe, expect, it } from 'vitest'

import { measurementsWithSex, parseBodyweightKg } from '@/lib/strength/strength-profile'

describe('saisie rapide', () => {
  it('conserve âge, taille et tour de taille quand seul le sexe change', () => {
    expect(
      measurementsWithSex({ sex: 'male', age: 31, height_cm: 168, waist_cm: 74 }, 'female'),
    ).toEqual({ sex: 'female', age: 31, height_cm: 168, waist_cm: 74 })
  })

  it('envoie les quatre champs même sans mesure enregistrée', () => {
    expect(measurementsWithSex(null, 'male')).toEqual({
      sex: 'male',
      age: null,
      height_cm: null,
      waist_cm: null,
    })
  })

  it.each([
    ['80', 80],
    ['80,5', 80.5],
    [' 80.55 ', 80.6],
    ['35', 35],
    ['250', 250],
    ['34,9', null],
    ['251', null],
    ['', null],
    ['80kg', null],
    ['8,0,5', null],
  ])('poids « %s »', (raw, expected) => {
    expect(parseBodyweightKg(raw)).toBe(expected)
  })
})
