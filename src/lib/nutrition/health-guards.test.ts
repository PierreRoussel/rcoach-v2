import { describe, expect, it } from 'vitest'

import {
  applyCalorieHealthGuards,
  boundWeeklyRateKg,
  calorieFloorForSex,
  calorieTargetWarnings,
  checkWeightGoalHealth,
  maxDailyDeficitKcal,
  minHealthyWeightKg,
} from './health-guards'

describe('calorieFloorForSex', () => {
  it('plancher selon le sexe, le plus prudent si inconnu', () => {
    expect(calorieFloorForSex('female')).toBe(1200)
    expect(calorieFloorForSex('male')).toBe(1500)
    expect(calorieFloorForSex(null)).toBe(1500)
    expect(calorieFloorForSex(undefined)).toBe(1500)
  })
})

describe('applyCalorieHealthGuards', () => {
  it('relève une cible sous le plancher', () => {
    expect(applyCalorieHealthGuards({ calories: 1100, tdee: 1500, weightKg: 80, sex: 'female' })).toBe(1200)
    expect(applyCalorieHealthGuards({ calories: 1300, tdee: 1700, weightKg: 80, sex: 'male' })).toBe(1500)
    expect(applyCalorieHealthGuards({ calories: 1300, tdee: 1700, weightKg: 80, sex: null })).toBe(1500)
  })

  it('borne le déficit à 1 % du poids par semaine', () => {
    // 50 kg → 0,5 kg/sem au plus → 550 kcal/j de déficit.
    expect(maxDailyDeficitKcal(50)).toBe(550)
    expect(applyCalorieHealthGuards({ calories: 1600, tdee: 2400, weightKg: 50, sex: 'female' })).toBe(1850)
  })

  it('laisse passer une cible raisonnable ou un surplus', () => {
    expect(applyCalorieHealthGuards({ calories: 2000, tdee: 2500, weightKg: 80, sex: 'male' })).toBe(2000)
    expect(applyCalorieHealthGuards({ calories: 2800, tdee: 2500, weightKg: 80, sex: 'male' })).toBe(2800)
  })
})

describe('boundWeeklyRateKg', () => {
  it('borne la perte, pas la prise', () => {
    expect(boundWeeklyRateKg(-0.5, 40)).toBeCloseTo(-0.4, 5)
    expect(boundWeeklyRateKg(-0.5, 80)).toBe(-0.5)
    expect(boundWeeklyRateKg(0.25, 40)).toBe(0.25)
    expect(boundWeeklyRateKg(-0.5, Number.NaN)).toBe(-0.5)
  })
})

describe('checkWeightGoalHealth', () => {
  it('poids minimal pour un IMC de 18,5', () => {
    // 1,70 m → 18,5 × 2,89 = 53,465 → 53,5 kg.
    expect(minHealthyWeightKg(170)).toBe(53.5)
  })

  it('refuse une cible de perte sous un IMC de 18,5', () => {
    const result = checkWeightGoalHealth({ currentKg: 60, targetKg: 52, heightCm: 170 })
    expect(result.status).toBe('underweight')
    if (result.status !== 'underweight') return
    expect(result.reason).toBe('target')
    expect(result.message).toContain('53,5')
    expect(result.message).toContain('professionnel de santé')
  })

  it('accepte une cible juste au seuil', () => {
    expect(checkWeightGoalHealth({ currentKg: 60, targetKg: 53.5, heightCm: 170 }).status).toBe('ok')
    expect(checkWeightGoalHealth({ currentKg: 60, targetKg: 53.4, heightCm: 170 }).status).toBe('underweight')
  })

  it('refuse toute perte quand l’IMC actuel est déjà bas', () => {
    const result = checkWeightGoalHealth({ currentKg: 52, targetKg: 51.5, heightCm: 170 })
    expect(result.status).toBe('underweight')
    if (result.status !== 'underweight') return
    expect(result.reason).toBe('current')
  })

  it('ne bloque ni la prise de masse, ni le maintien, ni une taille inconnue', () => {
    expect(checkWeightGoalHealth({ currentKg: 50, targetKg: 55, heightCm: 170 }).status).toBe('ok')
    expect(checkWeightGoalHealth({ currentKg: 50, targetKg: 50, heightCm: 170 }).status).toBe('ok')
    expect(checkWeightGoalHealth({ currentKg: 60, targetKg: 45, heightCm: null }).status).toBe('ok')
  })
})

describe('calorieTargetWarnings', () => {
  it('aucun avertissement pour une cible raisonnable', () => {
    expect(calorieTargetWarnings({ calories: 2000, tdee: 2400, weightKg: 75, sex: 'male' })).toEqual([])
  })

  it('signale une cible sous le plancher et une perte trop rapide', () => {
    const warnings = calorieTargetWarnings({ calories: 1000, tdee: 2200, weightKg: 60, sex: 'female' })
    expect(warnings.map((w) => w.kind)).toEqual(['below_floor', 'loss_too_fast'])
    expect(warnings[1]?.message).toContain('1 %')
  })

  it('sexe inconnu : plancher le plus prudent', () => {
    const warnings = calorieTargetWarnings({ calories: 1400, tdee: 1600, weightKg: 70, sex: null })
    expect(warnings.map((w) => w.kind)).toEqual(['below_floor'])
    expect(warnings[0]?.message).toContain('1 500')
  })
})
