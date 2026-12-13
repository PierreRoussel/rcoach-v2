import { calculateBmr, calculateTdee, type TdeeInput } from '@/lib/nutrition/tdee'
import type { ActivityLevel, NutritionSex } from '@/lib/nutrition/types'

export { calculateBmr, calculateTdee }

export const SEX_LABELS_FR: Record<NutritionSex, string> = {
  male: 'Homme',
  female: 'Femme',
}

export const ACTIVITY_LEVEL_LABELS_FR: Record<ActivityLevel, string> = {
  sedentary: 'Sédentaire',
  light: 'Léger',
  moderate: 'Modéré',
  active: 'Actif',
  very_active: 'Très actif',
}

export const ACTIVITY_LEVEL_DESCRIPTIONS_FR: Record<ActivityLevel, string> = {
  sedentary: 'Peu ou pas d’exercice',
  light: '1 à 3 séances légères par semaine',
  moderate: '3 à 5 séances par semaine',
  active: '6 à 7 séances ou travail physique',
  very_active: 'Sport intense ou travail très physique',
}

export const ACTIVITY_LEVELS: ActivityLevel[] = [
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
]

export type AnthropometricValues = {
  sex: NutritionSex
  age: number
  heightCm: number
  weightKg: number
}

export function computeBmrRounded(input: AnthropometricValues) {
  return Math.round(calculateBmr(input))
}

/** DEJ / TDEE d’entretien (sans déficit ni surplus objectif). */
export function computeMaintenanceTdee(
  input: AnthropometricValues & { activityLevel: ActivityLevel },
) {
  const tdeeInput: TdeeInput = {
    ...input,
    goal: 'maintain',
  }
  const { bmr, tdee } = calculateTdee(tdeeInput)
  return { bmr, tdee }
}