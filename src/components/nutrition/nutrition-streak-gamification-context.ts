import { createContext, useContext } from 'react'

export type NutritionStreakGamificationContextValue = {
  displayStreak: number
  isFrozen: boolean
  recoveryProgress: number | null
  validatedToday: boolean
  isLoading: boolean
  isStreakDataReady: boolean
  error: Error | null
  validateTodayIfNeeded: (input: {
    loggedDate: string
    hadEntriesBefore: boolean
  }) => Promise<void>
  reconcileOnDietPageOpen: () => Promise<void>
  showRecoveryChallenge: () => void
  dismissRecoveryDialog: () => void
}

export const NutritionStreakGamificationContext =
  createContext<NutritionStreakGamificationContextValue | null>(null)

export function useOptionalNutritionStreakGamification() {
  return useContext(NutritionStreakGamificationContext)
}

export function useNutritionStreakGamification() {
  const context = useOptionalNutritionStreakGamification()

  if (!context) {
    throw new Error(
      'useNutritionStreakGamification must be used within NutritionStreakGamificationProvider',
    )
  }

  return context
}

export function useNutritionStreakGamificationActions() {
  const {
    validateTodayIfNeeded,
    reconcileOnDietPageOpen,
    isStreakDataReady,
    showRecoveryChallenge,
  } = useNutritionStreakGamification()

  return {
    validateTodayIfNeeded,
    reconcileOnDietPageOpen,
    isStreakDataReady,
    showRecoveryChallenge,
  }
}

export function useOptionalNutritionStreakGamificationActions() {
  const context = useContext(NutritionStreakGamificationContext)

  return context
    ? {
        validateTodayIfNeeded: context.validateTodayIfNeeded,
        reconcileOnDietPageOpen: context.reconcileOnDietPageOpen,
      }
    : null
}
