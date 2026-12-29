import { useQuery } from '@tanstack/react-query'

import { GOAL_STEP_ACTIVITY } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { toDateKey } from '@/lib/nutrition/dates'

/** Séances et jours de repas notés pendant une étape ; `undefined` tant que rien n'est lu. */
export function useGoalStepActivity(from: Date, to: Date) {
  const { nhost, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: ['goal-step-activity', userId, from.toISOString(), to.toISOString()],
    enabled: Boolean(userId),
    queryFn: async () => {
      const data = await graphqlRequest<{
        workouts: { id: string }[]
        meal_log_entries: { logged_date: string }[]
      }>(nhost, GOAL_STEP_ACTIVITY, {
        userId,
        start: from.toISOString(),
        from: toDateKey(from),
        to: toDateKey(to),
      })
      return { sessions: data.workouts.length, loggedDays: data.meal_log_entries.length }
    },
  })
}
