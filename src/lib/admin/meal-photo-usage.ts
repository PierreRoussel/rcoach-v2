import { z } from 'zod'

/** Suivi du mois des photos de repas, renvoyé par `admin-kpi` (action `meal_photo_usage`). */
export const mealPhotoUsageSchema = z.object({
  spentUsd: z.number().min(0),
  budgetUsd: z.number().min(0),
  attempts: z.number().int().min(0),
  success: z.number().int().min(0),
  errors: z.number().int().min(0),
})
export type MealPhotoUsage = z.infer<typeof mealPhotoUsageSchema>

export const MEAL_PHOTO_BUDGET_ALERT_RATIO = 0.8

function formatUsd(value: number, digits = 2) {
  return `${value.toFixed(digits).replace('.', ',')} $`
}

export function describeMealPhotoUsage(usage: MealPhotoUsage) {
  const errorRate = usage.attempts > 0 ? Math.round((usage.errors / usage.attempts) * 100) : 0
  const averageCost = usage.attempts > 0 ? usage.spentUsd / usage.attempts : 0
  return {
    spending: `${formatUsd(usage.spentUsd)} / ${formatUsd(usage.budgetUsd)}`,
    details: `${usage.success} réussie${usage.success > 1 ? 's' : ''} · ${errorRate} % d’erreurs · ${formatUsd(averageCost, 4)} par essai`,
    nearBudget: usage.spentUsd >= usage.budgetUsd * MEAL_PHOTO_BUDGET_ALERT_RATIO,
  }
}
