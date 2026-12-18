import { formatCalories } from '@/lib/nutrition/nutrient-math'
import type { MealLogEntry, MealType } from '@/lib/nutrition/types'

type MealEntryInsertSource = Pick<
  MealLogEntry,
  | 'logged_date'
  | 'meal_type'
  | 'food_id'
  | 'custom_name'
  | 'quantity_g'
  | 'servings'
  | 'calories'
  | 'carbs_g'
  | 'protein_g'
  | 'fat_g'
>

/**
 * Objet `insert_meal_log_entries_one` reproduisant une entrée existante (restauration
 * après suppression, ou copie vers un autre jour / repas via `target`). Même format que
 * la file de sync (`insert_meal_entry`) : aucune donnée nouvelle.
 */
export function buildMealEntryInsertObject(
  entry: MealEntryInsertSource,
  target?: { loggedDate: string; mealType: MealType },
) {
  return {
    logged_date: target?.loggedDate ?? entry.logged_date,
    meal_type: target?.mealType ?? entry.meal_type,
    food_id: entry.food_id,
    custom_name: entry.custom_name,
    quantity_g: entry.quantity_g,
    servings: entry.servings,
    calories: entry.calories,
    carbs_g: entry.carbs_g,
    protein_g: entry.protein_g,
    fat_g: entry.fat_g,
  }
}

export type MealCopySummary = {
  count: number
  calories: number
}

export function summarizeMealCopy(
  entries: ReadonlyArray<Pick<MealLogEntry, 'calories'>>,
): MealCopySummary {
  return {
    count: entries.length,
    calories: entries.reduce((sum, entry) => {
      const value = Number(entry.calories)
      return sum + (Number.isFinite(value) ? value : 0)
    }, 0),
  }
}

export function formatFoodCount(count: number) {
  return count > 1 ? `${count} aliments` : `${count} aliment`
}

/** « 3 aliments · 640 kcal » */
export function formatMealCopySummary(summary: MealCopySummary) {
  return `${formatFoodCount(summary.count)} · ${formatCalories(summary.calories)} kcal`
}

/** Toast après copie : « 3 aliments ajoutés » / « 1 aliment ajouté ». */
export function formatMealCopyToast(count: number) {
  return count > 1 ? `${count} aliments ajoutés` : '1 aliment ajouté'
}
