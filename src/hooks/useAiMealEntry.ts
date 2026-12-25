import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { GET_AI_USAGE_TODAY } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { analyzeMealText } from '@/lib/nutrition/ai-entry/analyze-meal-text'
import {
  AI_MEAL_PHOTO_FEATURE,
  AI_MEAL_PHOTO_MAX_SIDE,
  AI_MEAL_TEXT_FEATURE,
  type AiMealItem,
  remainingAiMealAnalyses,
  startOfParisDay,
} from '@/lib/nutrition/ai-entry/contract'
import {
  analyzeMealPhoto,
  fetchMealPhotoQuota,
  MealPhotoError,
} from '@/lib/nutrition/ai-entry/analyze-meal-photo'
import { OIL_REFERENCE_KEY } from '@/lib/nutrition/ai-entry/food-reference'
import { loadItemReferenceFoods, matchAiMealItems } from '@/lib/nutrition/ai-entry/match-items'
import { fetchReferenceFoods } from '@/lib/nutrition/ai-entry/reference-foods'
import { searchFoodsInDatabase } from '@/lib/nutrition/food-search'
import type { PersonalFoodSearchCandidate } from '@/lib/nutrition/personal-food-search'
import type { MealType } from '@/lib/nutrition/types'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { prepareImage } from '@/lib/session-import/prepare-image'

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

/** Aliments reconnus → lignes de revue : même chemin pour le texte et la photo. */
function useMatchAiItems(personal: PersonalFoodSearchCandidate[]) {
  const { nhost, user } = useAuth()

  return async (items: AiMealItem[]) => {
    const referenceFoods = await loadItemReferenceFoods(items, (references) =>
      fetchReferenceFoods(nhost, references),
    )
    const matches = await matchAiMealItems(items, {
      personal,
      userId: user?.id,
      referenceFoods,
      search: (query) =>
        searchFoodsInDatabase(nhost, query, { userId: user?.id, totalLimit: AI_MEAL_SEARCH_LIMIT }),
    })
    return { matches, oilFood: referenceFoods.get(OIL_REFERENCE_KEY) ?? null }
  }
}

/** Analyse le texte (fonction IA) puis rapproche chaque aliment du catalogue. */
export function useAnalyzeMealText(personal: PersonalFoodSearchCandidate[]) {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const matchItems = useMatchAiItems(personal)

  return useMutation({
    mutationFn: async (input: { text: string; mealType: MealType; isOnline: boolean }) => {
      const analysis = await analyzeMealText(
        nhost,
        { text: input.text, mealType: input.mealType },
        { isOnline: input.isOnline },
      )
      queryClient.setQueryData(aiMealUsageQueryKey(user?.id), analysis.remaining)

      return matchItems(analysis.items)
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: aiMealUsageQueryKey(user?.id) })
    },
  })
}

export function mealPhotoQuotaQueryKey(userId: string | undefined) {
  return ['ai-usage', AI_MEAL_PHOTO_FEATURE, userId] as const
}

/** Photos restantes, lues côté serveur (à vie en gratuit, par mois en Premium). */
export function useMealPhotoQuota(enabled: boolean) {
  const { nhost, user } = useAuth()

  return useQuery({
    queryKey: mealPhotoQuotaQueryKey(user?.id),
    enabled: enabled && Boolean(user?.id),
    staleTime: 0,
    retry: false,
    queryFn: () => fetchMealPhotoQuota(nhost),
  })
}

/** Photo → JPEG réduit → fonction IA → lignes de revue. */
export function useAnalyzeMealPhoto(personal: PersonalFoodSearchCandidate[]) {
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const matchItems = useMatchAiItems(personal)

  return useMutation({
    mutationFn: async (input: {
      file: Blob
      rotation: number
      note: string
      mealType: MealType
      isOnline: boolean
    }) => {
      if (!input.isOnline) throw new MealPhotoError('offline')
      const image = await prepareImage(input.file, input.rotation, AI_MEAL_PHOTO_MAX_SIDE)
      const analysis = await analyzeMealPhoto(
        nhost,
        { image: image.base64, note: input.note, mealType: input.mealType },
        { isOnline: input.isOnline },
      )
      queryClient.setQueryData(mealPhotoQuotaQueryKey(user?.id), analysis.quota)
      return matchItems(analysis.items)
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: mealPhotoQuotaQueryKey(user?.id) })
    },
  })
}
