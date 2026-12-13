import type { NutritionSex } from '@/lib/nutrition/types'

export type BodyFatInput = {
  sex: NutritionSex
  age: number
  heightCm: number
  weightKg: number
}

/** Indice de masse corporelle (kg/m²). */
export function calculateBmi(weightKg: number, heightCm: number) {
  const heightM = heightCm / 100
  if (heightM <= 0 || weightKg <= 0) {
    return NaN
  }
  return weightKg / (heightM * heightM)
}

/**
 * Estimation IMG % — formule Deurenberg (pas de mensurations).
 * Sexe : homme = 1, femme = 0.
 */
export function calculateBodyFatPercentDeurenberg(input: BodyFatInput) {
  const bmi = calculateBmi(input.weightKg, input.heightCm)
  if (!Number.isFinite(bmi)) {
    return NaN
  }

  const sexFactor = input.sex === 'male' ? 1 : 0
  return 1.2 * bmi + 0.23 * input.age - 10.8 * sexFactor - 5.4
}

/** Borne l’affichage sur une plage plausible (l’estimation brute peut dépasser). */
export function clampBodyFatPercent(percent: number) {
  if (!Number.isFinite(percent)) {
    return null
  }
  return Math.min(75, Math.max(2, percent))
}

export function formatBodyFatPercent(percent: number) {
  const clamped = clampBodyFatPercent(percent)
  if (clamped === null) {
    return null
  }
  return `${Math.round(clamped)} %`
}