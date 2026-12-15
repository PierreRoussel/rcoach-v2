import type { Food } from '@/lib/nutrition/types'

/** Les aliments `source = user` sont visibles par tous (spec nutrition-shared-user-foods). */
export const USER_FOOD_SHARING_NOTICE =
  'Les aliments créés sont partagés avec tous les utilisateurs RCoach.'

export const FOOD_IN_USE_BY_OTHERS_MESSAGE = 'Cet aliment est utilisé par d’autres utilisateurs.'

export function describeExistingBarcodeFood(food: Pick<Food, 'name' | 'brand'>) {
  const label = [food.name, food.brand].filter(Boolean).join(' · ')
  return `Cet aliment existe déjà (« ${label} ») : il est sélectionné pour éviter un doublon.`
}

function errorMessage(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).toLowerCase()
}

/** Suppression d'un aliment encore référencé par un journal (FK `meal_log_entries.food_id`). */
export function isFoodInUseError(error: unknown) {
  const message = errorMessage(error)
  return message.includes('update or delete on table "foods"') && message.includes('foreign key')
}

export function toFoodDeleteErrorMessage(error: unknown) {
  if (isFoodInUseError(error)) {
    return FOOD_IN_USE_BY_OTHERS_MESSAGE
  }

  return error instanceof Error ? error.message : 'Suppression impossible.'
}
