import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { GET_AI_USAGE_TODAY } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { analyzeMealText } from '@/lib/nutrition/ai-entry/analyze-meal-text'
import {
  AI_MEAL_TEXT_FEATURE,
  remainingAiMealAnalyses,
  startOfParisDay,
} from '@/lib/nutrition/ai-entry/contract'
import { matchAiMealItems } from '@/lib/nutrition/ai-entry/match-items'
import { searchFoodsInDatabase } from '@/lib/nutrition/food-search'
import type { PersonalFoodSearchCandidate } from '@/lib/nutrition/personal-food-search'
import type { MealType } from '@/lib/nutrition/types'
import { useAuth } from '@/lib/nhost/AuthProvider'

const AI_MEAL_SEARCH_LIMIT = 10

export function aiMealUsageQueryKey(userId: string | undefined) {
  return ['ai-usage-today', AI_MEAL_TEXT_FEATURE, userId] as const
}

/** Analyses restantes aujourd'hui (minuit Europe/Paris) : `staleTime: 0` → relu à chaque activation. */
export function useAiMealUsageToday(enabled: boolean) {
  const { nhost, user } = useAuth()

  return useQuery({
    queryKey: aiMealUsageQueryKey(user?.id),
    enabled: enabled && Boolean(user?.id),
    staleTime: 0,
    queryFn: async () => {
      const data = await graphqlRequest<{
        ai_usage_events_aggregate: { aggregate: { count: number } | null }
      }>(nhost, GET_AI_USAGE_TODAY, { feature: AI_MEAL_TEXT_FEATURE, since: startOfParisDay() })
      return remainingAiMealAnalyses(data.ai_usage_events_aggregate.aggregate?.count ?? 0)
    },
  })
}

/** Analyse le texte (fonction IA) puis rapproche chaque aliment du catalogue. */
export function useAnalyzeMealText(personal: PersonalFoodSearchCandidate[]) {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { text: string; mealType: MealType; isOnline: boolean }) => {
      const analysis = await analyzeMealText(
        nhost,
        { text: input.text, mealType: input.mealType },
        { isOnline: input.isOnline },
      )
      queryClient.setQueryData(aiMealUsageQueryKey(user?.id), analysis.remaining)

      const matches = await matchAiMealItems(analysis.items, {
        personal,
        userId: user?.id,
        search: (query) =>
          searchFoodsInDatabase(nhost, query, { userId: user?.id, totalLimit: AI_MEAL_SEARCH_LIMIT }),
      })
      return { matches, remaining: analysis.remaining }
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: aiMealUsageQueryKey(user?.id) })
    },
  })
}
