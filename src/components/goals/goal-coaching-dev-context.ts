import { createContext, useContext } from 'react'

export const GoalCoachingDevContext = createContext<{
  forcePrompt: () => void
  resetDevState: () => void
} | null>(null)

export function useGoalCoachingDevTools() {
  const context = useContext(GoalCoachingDevContext)
  if (!context) {
    return null
  }
  return context
}
