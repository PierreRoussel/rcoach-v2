import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useOptionalNutritionStreakGamificationActions } from '@/components/nutrition/nutrition-streak-gamification-context'
import { trackFunnelStep } from '@/lib/analytics/funnel'
import {
  DELETE_MEAL_LOG_ENTRY,
  INSERT_MEAL_LOG_ENTRY,
  UPDATE_MEAL_LOG_ENTRY,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { buildPendingMealLogEntry, buildPendingQuickMealLogEntry } from '@/lib/nutrition/offline-meal-entry'
import { isLocalFoodId } from '@/lib/nutrition/offline-food'
import { scaleNutrientsPer100g, type PortionInput } from '@/lib/nutrition/nutrient-math'
import { portionToStoredFields } from '@/lib/nutrition/portion-options'
import { buildMealEntryInsertObject } from '@/lib/nutrition/meal-copy'
import { nutritionDayQueryKey } from '@/lib/nutrition/nutrition-day-cache-id'
import { toDateKey } from '@/lib/nutrition/dates'
import type { Food, MealLogEntry, MealType } from '@/lib/nutrition/types'
import type { NutritionDaySummary } from '@/hooks/useNutritionDay'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  enqueueNutritionMutation,
  removeMealEntryFromDayCache,
  syncMealEntryInsert,
  syncMealEntryUpdate,
} from '@/lib/graphql/nutrition-sync-queue'
import { flushSyncQueue } from '@/lib/graphql/sync-queue'
import { shouldQueueNutritionMutation } from '@/lib/graphql/nutrition-mutation-policy'

export type AddMealEntryInput = {
  loggedDate: string
  mealType: MealType
  food: Food
  portion: PortionInput
}

export type AddQuickMealEntryInput = {
  loggedDate: string
  mealType: MealType
  name: string
  calories: number
  carbsG: number
  proteinG: number
  fatG: number
}

export type MealMutationResult = {
  entry: MealLogEntry
  offline: boolean
}

function buildQuickMealEntryObject(input: AddQuickMealEntryInput) {
  return {
    logged_date: input.loggedDate,
    meal_type: input.mealType,
    food_id: null,
    custom_name: input.name.trim(),
    quantity_g: null,
    servings: null,
    calories: input.calories,
    carbs_g: input.carbsG,
    protein_g: input.proteinG,
    fat_g: input.fatG,
  }
}

function buildMealEntryObject(input: AddMealEntryInput) {
  const nutrients = scaleNutrientsPer100g(input.food, input.portion)
  const stored = portionToStoredFields(input.food, input.portion)

  return {
    logged_date: input.loggedDate,
    meal_type: input.mealType,
    food_id: input.food.id,
    quantity_g: stored.quantity_g,
    servings: stored.servings,
    calories: nutrients.calories,
    carbs_g: nutrients.carbsG,
    protein_g: nutrients.proteinG,
    fat_g: nutrients.fatG,
  }
}

export function useMealLogMutations() {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const streakActions = useOptionalNutritionStreakGamificationActions()
  const today = toDateKey(new Date())

  const invalidate = async (date?: string) => {
    await queryClient.invalidateQueries({ queryKey: ['nutrition-day'] })
    await queryClient.invalidateQueries({ queryKey: ['nutrition-hints'] })
    await queryClient.invalidateQueries({ queryKey: ['meal-log-foods'] })
    await queryClient.invalidateQueries({ queryKey: ['frequent-foods'] })
    await queryClient.invalidateQueries({ queryKey: ['nutrition-log-history'] })
    await queryClient.invalidateQueries({ queryKey: ['nutrition-sync-pending'] })
    if (date && user?.id) {
      await queryClient.invalidateQueries({ queryKey: nutritionDayQueryKey(user.id, date) })
    }
  }

  const flushPendingSync = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return
    }

    await flushSyncQueue(nhost)
    await queryClient.invalidateQueries({ queryKey: ['nutrition-sync-pending'] })
  }

  function countEntriesBefore(loggedDate: string) {
    const summary = queryClient.getQueryData<NutritionDaySummary>(
      nutritionDayQueryKey(user?.id, loggedDate),
    )
    return summary?.entries.length ?? 0
  }

  async function handleStreakAfterAdd(loggedDate: string, hadEntriesBefore: number) {
    if (!streakActions || loggedDate !== today) {
      return
    }

    await streakActions.validateTodayIfNeeded({
      loggedDate,
      hadEntriesBefore: hadEntriesBefore > 0,
    })
  }

  const addEntry = useMutation({
    mutationFn: async (input: AddMealEntryInput): Promise<MealMutationResult & { hadEntriesBefore: number }> => {
      const hadEntriesBefore = countEntriesBefore(input.loggedDate)
      const object = buildMealEntryObject(input)

      try {
        const data = await graphqlRequest<{
          insert_meal_log_entries_one: MealLogEntry
        }>(nhost, INSERT_MEAL_LOG_ENTRY, { object })

        await flushPendingSync()

        return {
          entry: data.insert_meal_log_entries_one,
          offline: false,
          hadEntriesBefore,
        }
      } catch (error) {
        if (
          !shouldQueueNutritionMutation(error, {
            hasLocalFoodReference: isLocalFoodId(input.food.id),
          })
        ) {
          throw error instanceof Error ? error : new Error("Impossible d'ajouter l'aliment.")
        }

        const entryId = await syncMealEntryInsert(nhost, {
          userId: user?.id ?? 'offline',
          object,
          food: input.food,
        })

        return {
          entry: buildPendingMealLogEntry({
            id: entryId,
            userId: user?.id ?? 'offline',
            loggedDate: input.loggedDate,
            mealType: input.mealType,
            food: input.food,
            portion: input.portion,
          }),
          offline: true,
          hadEntriesBefore,
        }
      }
    },
    onSuccess: async (data, variables) => {
      await invalidate(variables.loggedDate)
      trackFunnelStep('meal_logged')
      await handleStreakAfterAdd(variables.loggedDate, data.hadEntriesBefore)
    },
  })

  const addQuickEntry = useMutation({
    mutationFn: async (input: AddQuickMealEntryInput): Promise<MealMutationResult & { hadEntriesBefore: number }> => {
      const hadEntriesBefore = countEntriesBefore(input.loggedDate)
      const object = buildQuickMealEntryObject(input)

      try {
        const data = await graphqlRequest<{
          insert_meal_log_entries_one: MealLogEntry
        }>(nhost, INSERT_MEAL_LOG_ENTRY, { object })

        await flushPendingSync()

        return {
          entry: data.insert_meal_log_entries_one,
          offline: false,
          hadEntriesBefore,
        }
      } catch (error) {
        if (!shouldQueueNutritionMutation(error)) {
          throw error instanceof Error ? error : new Error("Impossible d'ajouter l'aliment.")
        }

        const entryId = await syncMealEntryInsert(nhost, {
          userId: user?.id ?? 'offline',
          object,
        })

        return {
          entry: buildPendingQuickMealLogEntry({
            id: entryId,
            userId: user?.id ?? 'offline',
            loggedDate: input.loggedDate,
            mealType: input.mealType,
            name: input.name,
            calories: input.calories,
            carbsG: input.carbsG,
            proteinG: input.proteinG,
            fatG: input.fatG,
          }),
          offline: true,
          hadEntriesBefore,
        }
      }
    },
    onSuccess: async (data, variables) => {
      await invalidate(variables.loggedDate)
      trackFunnelStep('meal_logged')
      await handleStreakAfterAdd(variables.loggedDate, data.hadEntriesBefore)
    },
  })

  const updateEntry = useMutation({
    mutationFn: async (input: {
      id: string
      loggedDate: string
      mealType: MealType
      food: Food
      portion: PortionInput
    }): Promise<MealMutationResult> => {
      const nutrients = scaleNutrientsPer100g(input.food, input.portion)
      const stored = portionToStoredFields(input.food, input.portion)
      const changes = {
        quantity_g: stored.quantity_g,
        servings: stored.servings,
        calories: nutrients.calories,
        carbs_g: nutrients.carbsG,
        protein_g: nutrients.proteinG,
        fat_g: nutrients.fatG,
      }

      try {
        const data = await graphqlRequest<{
          update_meal_log_entries_by_pk: MealLogEntry
        }>(nhost, UPDATE_MEAL_LOG_ENTRY, { id: input.id, changes })

        await flushPendingSync()

        return {
          entry: data.update_meal_log_entries_by_pk,
          offline: false,
        }
      } catch (error) {
        if (
          !shouldQueueNutritionMutation(error, {
            hasLocalFoodReference: isLocalFoodId(input.food.id),
          })
        ) {
          throw error instanceof Error ? error : new Error("Impossible de modifier l'aliment.")
        }

        await syncMealEntryUpdate(nhost, input.id, changes)

        return {
          entry: buildPendingMealLogEntry({
            id: input.id,
            userId: user?.id ?? 'offline',
            loggedDate: input.loggedDate,
            mealType: input.mealType,
            food: input.food,
            portion: input.portion,
          }),
          offline: true,
        }
      }
    },
    onSuccess: async (_data, variables) => {
      await invalidate(variables.loggedDate)
    },
  })

  const deleteEntry = useMutation({
    mutationFn: async (input: { id: string; loggedDate: string }) => {
      await removeMealEntryFromDayCache(input.id)

      try {
        const data = await graphqlRequest<{
          delete_meal_log_entries_by_pk: { id: string } | null
        }>(nhost, DELETE_MEAL_LOG_ENTRY, { id: input.id })

        if (!data.delete_meal_log_entries_by_pk) {
          return
        }

        await flushPendingSync()
      } catch (error) {
        if (!shouldQueueNutritionMutation(error)) {
          throw error instanceof Error ? error : new Error("Impossible de supprimer l'aliment.")
        }

        await enqueueNutritionMutation('delete_meal_entry', { id: input.id })
      }
    },
    onSuccess: async (_data, variables) => {
      await invalidate(variables.loggedDate)
    },
  })

  /**
   * Réinsère une entrée existante (même format que la file `insert_meal_entry`) :
   * restauration après suppression, ou copie vers un autre jour / repas via `target`.
   */
  async function insertEntryCopy(
    entry: MealLogEntry,
    target?: { loggedDate: string; mealType: MealType },
  ): Promise<MealMutationResult> {
    const object = buildMealEntryInsertObject(entry, target)

    try {
      const data = await graphqlRequest<{
        insert_meal_log_entries_one: MealLogEntry
      }>(nhost, INSERT_MEAL_LOG_ENTRY, { object })

      return {
        entry: data.insert_meal_log_entries_one,
        offline: false,
      }
    } catch (error) {
      if (
        !shouldQueueNutritionMutation(error, {
          hasLocalFoodReference: Boolean(entry.food_id && isLocalFoodId(entry.food_id)),
        })
      ) {
        throw error instanceof Error ? error : new Error("Impossible d'ajouter l'aliment.")
      }

      const entryId = await syncMealEntryInsert(nhost, {
        userId: user?.id ?? 'offline',
        object,
        food: entry.food ?? undefined,
      })

      if (entry.food) {
        return {
          entry: buildPendingMealLogEntry({
            id: entryId,
            userId: user?.id ?? 'offline',
            loggedDate: object.logged_date,
            mealType: object.meal_type,
            food: entry.food,
            portion:
              entry.quantity_g != null
                ? { mode: 'grams', quantityG: Number(entry.quantity_g) }
                : { mode: 'servings', servings: Number(entry.servings ?? 1) },
          }),
          offline: true,
        }
      }

      return {
        entry: buildPendingQuickMealLogEntry({
          id: entryId,
          userId: user?.id ?? 'offline',
          loggedDate: object.logged_date,
          mealType: object.meal_type,
          name: entry.custom_name ?? 'Aliment',
          calories: Number(entry.calories),
          carbsG: Number(entry.carbs_g),
          proteinG: Number(entry.protein_g),
          fatG: Number(entry.fat_g),
        }),
        offline: true,
      }
    }
  }

  const restoreEntry = useMutation({
    mutationFn: async (input: { entry: MealLogEntry }): Promise<MealMutationResult> => {
      const result = await insertEntryCopy(input.entry)
      if (!result.offline) {
        await flushPendingSync()
      }
      return result
    },
    onSuccess: async (_data, variables) => {
      await invalidate(variables.entry.logged_date)
    },
  })

  /**
   * « Copier le repas d'hier » : une insertion par aliment, chacune passant par la file
   * hors ligne si besoin (aucun nouveau type de mutation en file).
   */
  const copyEntries = useMutation({
    mutationFn: async (input: {
      entries: MealLogEntry[]
      loggedDate: string
      mealType: MealType
    }): Promise<{ entries: MealLogEntry[]; offline: boolean; hadEntriesBefore: number }> => {
      const hadEntriesBefore = countEntriesBefore(input.loggedDate)
      const copied: MealLogEntry[] = []
      let offline = false

      try {
        for (const entry of input.entries) {
          const result = await insertEntryCopy(entry, {
            loggedDate: input.loggedDate,
            mealType: input.mealType,
          })
          copied.push(result.entry)
          offline ||= result.offline
        }
      } finally {
        // Copie partielle (erreur au milieu) : rafraîchir quand même ce qui a été ajouté.
        if (copied.length > 0) {
          await invalidate(input.loggedDate)
        }
      }

      if (!offline) {
        await flushPendingSync()
      }

      return { entries: copied, offline, hadEntriesBefore }
    },
    onSuccess: async (data, variables) => {
      trackFunnelStep('meal_logged')
      await handleStreakAfterAdd(variables.loggedDate, data.hadEntriesBefore)
    },
  })

  return { addEntry, addQuickEntry, updateEntry, deleteEntry, restoreEntry, copyEntries }
}
