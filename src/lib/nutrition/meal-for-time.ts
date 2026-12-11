import type { MealType } from '@/lib/nutrition/types'

/**
 * Repas suggéré selon l'heure locale :
 * matin → petit-déjeuner, autour de midi → déjeuner,
 * après-midi → collation, soir → dîner.
 */
export function getMealTypeForHour(hour: number): MealType {
  if (hour < 11) {
    return 'breakfast'
  }

  if (hour < 14) {
    return 'lunch'
  }

  if (hour < 17) {
    return 'snack'
  }

  return 'dinner'
}

export function getMealTypeForNow(now = new Date()): MealType {
  return getMealTypeForHour(now.getHours())
}
