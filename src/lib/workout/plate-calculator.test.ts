import { describe, expect, it } from 'vitest'

import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import {
  formatPlatesPerSideLabel,
  isPlateCalculatorEligible,
  solvePlatesPerSide,
} from '@/lib/workout/plate-calculator'

describe('solvePlatesPerSide', () => {
  it('répartit exactement 100 kg sur une barre de 20 kg', () => {
    expect(solvePlatesPerSide(100, 20)).toEqual({
      platesPerSide: [25, 15],
      totalKg: 100,
      remainderKg: 0,
      status: 'exact',
    })
    // Sans disque de 15 kg (exemple de la spec).
    expect(solvePlatesPerSide(100, 20, [25, 20, 10, 5, 2.5, 1.25]).platesPerSide).toEqual([25, 10, 5])
  })

  it('gère les petits disques sans erreur flottante', () => {
    const solution = solvePlatesPerSide(102.5, 20)
    expect(solution.platesPerSide).toEqual([25, 15, 1.25])
    expect(solution.status).toBe('exact')
    expect(solution.totalKg).toBe(102.5)
  })

  it('renvoie la meilleure approximation sous la cible si inatteignable', () => {
    const solution = solvePlatesPerSide(22.5, 20, [25, 20, 15, 10, 5, 2.5])
    expect(solution.platesPerSide).toEqual([])
    expect(solution.totalKg).toBe(20)
    expect(solution.remainderKg).toBe(2.5)
    expect(solution.status).toBe('approx')

    const odd = solvePlatesPerSide(101, 20)
    expect(odd.totalKg).toBeLessThanOrEqual(101)
    expect(odd.remainderKg).toBeGreaterThan(0)
    expect(odd.status).toBe('approx')
  })

  it('barre seule quand la cible est la barre ou moins', () => {
    expect(solvePlatesPerSide(20, 20)).toMatchObject({ platesPerSide: [], totalKg: 20, status: 'bar_only' })
    expect(solvePlatesPerSide(10, 20)).toMatchObject({ platesPerSide: [], totalKg: 20, status: 'bar_only' })
  })

  it('tient compte d’une barre de 15 kg', () => {
    expect(solvePlatesPerSide(65, 15)).toMatchObject({ platesPerSide: [25], status: 'exact' })
  })
})

describe('formatPlatesPerSideLabel', () => {
  it('regroupe les disques identiques en français', () => {
    expect(formatPlatesPerSideLabel([20, 20, 10, 2.5])).toBe('2×20 · 1×10 · 1×2,5')
    expect(formatPlatesPerSideLabel([])).toBe('')
  })
})

describe('isPlateCalculatorEligible', () => {
  it('accepte les exercices à la barre chargés', () => {
    expect(isPlateCalculatorEligible({ name: 'Squat', equipment: 'barbell' })).toBe(true)
    expect(isPlateCalculatorEligible({ name: 'Curl', equipment: 'ez_bar' })).toBe(true)
    expect(isPlateCalculatorEligible({ name: 'Bench Press (Barbell)', equipment: null })).toBe(true)
  })

  it('refuse haltères, poids du corps et exercices chronométrés', () => {
    expect(isPlateCalculatorEligible({ name: 'Développé couché', equipment: 'dumbbell' })).toBe(false)
    expect(isPlateCalculatorEligible({ name: 'Pull-up', equipment: 'bodyweight' })).toBe(false)
    expect(
      isPlateCalculatorEligible({ name: 'Squat', equipment: 'barbell', tracking_mode: 'timed' }),
    ).toBe(false)
  })
})

describe('1RM du calculateur', () => {
  it('utilise la même formule Epley que les stats', () => {
    expect(estimateOneRepMax(100, 5)).toBe(116.7)
  })
})
