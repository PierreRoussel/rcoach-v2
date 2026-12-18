import {
  DEFAULT_MACRO_DISTRIBUTION,
  DEFAULT_MEAL_DISTRIBUTION,
} from '@/components/nutrition/distribution-defaults'
import type { MacroDistributionKey } from '@/components/nutrition/MacroDistributionSliders'
import type { MealDistributionKey } from '@/components/nutrition/MealDistributionSliders'
import { adjustLinkedPercentages } from '@/lib/nutrition/linked-percentages'
import type { ActivityLevel, NutritionSex } from '@/lib/nutrition/types'

export type NutritionWizardFormState = {
  sex: NutritionSex
  age: string
  heightCm: string
  weightKg: string
  activityLevel: ActivityLevel
  dailyCalories: string
  macroDistribution: typeof DEFAULT_MACRO_DISTRIBUTION
  mealDistribution: typeof DEFAULT_MEAL_DISTRIBUTION
}

export function createDefaultNutritionWizardState(): NutritionWizardFormState {
  return {
    sex: 'male',
    age: '30',
    heightCm: '175',
    weightKg: '75',
    activityLevel: 'moderate',
    dailyCalories: '2200',
    macroDistribution: { ...DEFAULT_MACRO_DISTRIBUTION },
    mealDistribution: { ...DEFAULT_MEAL_DISTRIBUTION },
  }
}

export function patchMacroDistribution(
  current: NutritionWizardFormState['macroDistribution'],
  key: MacroDistributionKey,
  value: number,
) {
  return adjustLinkedPercentages(current, key, value)
}

export function patchMealDistribution(
  current: NutritionWizardFormState['mealDistribution'],
  key: MealDistributionKey,
  value: number,
) {
  return adjustLinkedPercentages(current, key, value)
}
