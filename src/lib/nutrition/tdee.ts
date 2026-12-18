import { applyCalorieHealthGuards } from '@/lib/nutrition/health-guards'
import type { ActivityLevel, NutritionGoal, NutritionSex } from '@/lib/nutrition/types'

/** Coefficients d’activité appliqués au BMR (exportés pour la page méthode des calculateurs). */
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
}

const GOAL_ADJUSTMENTS: Record<NutritionGoal, number> = {
  lose: -500,
  maintain: 0,
  gain: 300,
}

export type TdeeInput = {
  sex: NutritionSex
  age: number
  heightCm: number
  weightKg: number
  activityLevel: ActivityLevel
  goal: NutritionGoal
}

export function calculateBmr(input: Pick<TdeeInput, 'sex' | 'age' | 'heightCm' | 'weightKg'>) {
  const { sex, age, heightCm, weightKg } = input

  if (sex === 'male') {
    return 10 * weightKg + 6.25 * heightCm - 5 * age + 5
  }

  return 10 * weightKg + 6.25 * heightCm - 5 * age - 161
}

export function calculateTdee(input: TdeeInput) {
  const bmr = calculateBmr(input)
  const activityMultiplier = ACTIVITY_MULTIPLIERS[input.activityLevel]
  const tdee = Math.round(bmr * activityMultiplier)
  const goalAdjustment = GOAL_ADJUSTMENTS[input.goal]

  return {
    bmr: Math.round(bmr),
    tdee,
    // Plancher selon le sexe et perte bornée à 1 % du poids par semaine (SPEC-LEGAL-004).
    dailyTarget: applyCalorieHealthGuards({
      calories: tdee + goalAdjustment,
      tdee,
      weightKg: input.weightKg,
      sex: input.sex,
    }),
  }
}

export function macroGramsFromPercentages(
  dailyCalories: number,
  carbsPct: number,
  proteinPct: number,
  fatPct: number,
) {
  return {
    carbsG: Math.round((dailyCalories * (carbsPct / 100)) / 4),
    proteinG: Math.round((dailyCalories * (proteinPct / 100)) / 4),
    fatG: Math.round((dailyCalories * (fatPct / 100)) / 9),
  }
}
