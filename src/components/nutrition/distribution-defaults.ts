import type { MacroDistributionKey } from '@/components/nutrition/MacroDistributionSliders'
import type { MealDistributionKey } from '@/components/nutrition/MealDistributionSliders'

export const DEFAULT_MACRO_DISTRIBUTION: Record<MacroDistributionKey, number> = {
  carbs: 40,
  protein: 30,
  fat: 30,
}

export const DEFAULT_MEAL_DISTRIBUTION: Record<MealDistributionKey, number> = {
  breakfast: 20,
  lunch: 35,
  snack: 10,
  dinner: 35,
}
