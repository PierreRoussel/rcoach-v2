import { useQuery } from '@tanstack/react-query'
import { subDays } from 'date-fns'
import { useMemo } from 'react'

import { useCoachClients } from '@/hooks/useCoach'
import { useMyProfile } from '@/hooks/useProfile'
import { getClientLabel } from '@/lib/coach/client-dashboard'
import { buildPortfolioRows } from '@/lib/coach/client-portfolio'
import { buildCoachWatchlist } from '@/lib/coach/coach-watchlist'
import {
  dateKey,
  type InsightMeal,
  type InsightProgram,
  type InsightWeight,
  type InsightWorkout,
} from '@/lib/coach/client-insights'
import { GET_COACH_CLIENT_INSIGHTS, GET_COACH_PORTFOLIO } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { macroGramsFromPercentages } from '@/lib/nutrition/tdee'
import { useAuth } from '@/lib/nhost/AuthProvider'

/** Fenêtres de données (jours). */
export const CLIENT_WORKOUT_DAYS = 120
/** 1 an : graphique « Année » et estimation du maintien. */
export const CLIENT_MEAL_DAYS = 366
export const CLIENT_WEIGHT_DAYS = 366
export const PORTFOLIO_WORKOUT_DAYS = 56
export const PORTFOLIO_MEAL_DAYS = 35
const RECENT_SESSIONS_LIMIT = 8

export type CoachClientInsightsData = {
  profile: { id: string; display_name: string } | null
  workouts: InsightWorkout[]
  meals: InsightMeal[]
  calorieTarget: number | null
  /** Objectif de protéines (g/j) dérivé de la cible calorique et de la part protéines. */
  proteinTargetG: number | null
  weights: InsightWeight[]
  programs: InsightProgram[]
  /** Mensurations saisies par l'athlète (métabolisme de base). */
  measurements: { sex: 'male' | 'female' | null; age: number | null; height_cm: number | null } | null
}

function proteinTargetFromSettings(
  settings: { daily_calorie_target: number | null; protein_pct: number | string | null } | null,
): number | null {
  const kcal = settings?.daily_calorie_target ?? null
  const pct = Number(settings?.protein_pct)
  if (!kcal || !Number.isFinite(pct) || pct <= 0) return null
  return macroGramsFromPercentages(kcal, 0, pct, 0).proteinG
}

export function useCoachClientInsights(athleteId: string) {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: ['coach', 'client-insights', athleteId],
    enabled: isAuthenticated && Boolean(athleteId),
    queryFn: async (): Promise<CoachClientInsightsData> => {
      const now = new Date()
      const data = await graphqlRequest<{
        profiles_by_pk: { id: string; display_name: string } | null
        workouts: InsightWorkout[]
        meal_log_entries: InsightMeal[]
        nutrition_settings_by_pk: { daily_calorie_target: number | null; protein_pct: number | string | null } | null
        user_measurements_by_pk: CoachClientInsightsData['measurements']
        weight_entries: InsightWeight[]
        programs: InsightProgram[]
      }>(nhost, GET_COACH_CLIENT_INSIGHTS, {
        athleteId,
        workoutsSince: subDays(now, CLIENT_WORKOUT_DAYS).toISOString(),
        mealsSince: dateKey(subDays(now, CLIENT_MEAL_DAYS)),
        weightSince: subDays(now, CLIENT_WEIGHT_DAYS).toISOString(),
      })
      return {
        profile: data.profiles_by_pk,
        workouts: data.workouts,
        meals: data.meal_log_entries,
        calorieTarget: data.nutrition_settings_by_pk?.daily_calorie_target ?? null,
        proteinTargetG: proteinTargetFromSettings(data.nutrition_settings_by_pk),
        weights: data.weight_entries.map((entry) => ({
          ...entry,
          weight_kg: Number(entry.weight_kg),
        })),
        programs: data.programs,
        measurements: data.user_measurements_by_pk ?? null,
      }
    },
  })
}

type PortfolioResponse = {
  workouts: Array<InsightWorkout & { user_id: string }>
  meal_log_entries: Array<{ user_id: string; logged_date: string }>
  programs: Array<InsightProgram & { athlete_id: string }>
}

/** Vue d'ensemble de tous les clients actifs, triée par risque de décrochage. */
export function useCoachPortfolio() {
  const { nhost, isAuthenticated } = useAuth()
  const clientsQuery = useCoachClients()
  const activeClients = useMemo(
    () => (clientsQuery.data ?? []).filter((c) => c.status === 'active' && c.athlete_id),
    [clientsQuery.data],
  )
  // Le coach voit aussi son propre profil sportif (entrée virtuelle « Moi-même »,
  // pas de relation coach_clients) : ses données lui appartiennent déjà.
  const { user } = useAuth()
  const { data: myProfile } = useMyProfile()
  const selfId = user?.id ?? null
  const clientIds = activeClients.map((c) => c.athlete_id!).filter((id) => id !== selfId)
  const athleteIds = selfId ? [selfId, ...clientIds] : clientIds

  const portfolioQuery = useQuery({
    queryKey: ['coach', 'portfolio', athleteIds],
    enabled: isAuthenticated && athleteIds.length > 0,
    queryFn: async () => {
      const now = new Date()
      return graphqlRequest<PortfolioResponse>(nhost, GET_COACH_PORTFOLIO, {
        athleteIds,
        workoutsSince: subDays(now, PORTFOLIO_WORKOUT_DAYS).toISOString(),
        mealsSince: dateKey(subDays(now, PORTFOLIO_MEAL_DAYS)),
      })
    },
  })

  const rows = useMemo(
    () =>
      buildPortfolioRows(
        [
          ...(selfId
            ? [{ athleteId: selfId, label: myProfile?.display_name || 'Moi-même', email: null, isSelf: true }]
            : []),
          ...activeClients
            .filter((client) => client.athlete_id !== selfId)
            .map((client) => ({
              athleteId: client.athlete_id!,
              label: getClientLabel(client),
              email: client.invited_email,
              since: client.created_at,
            })),
        ],
        portfolioQuery.data ?? { workouts: [], meal_log_entries: [], programs: [] },
      ),
    [activeClients, portfolioQuery.data, selfId, myProfile?.display_name],
  )

  // Activité récente dérivée de la même requête (plus de second appel ListClientWorkouts).
  const recentWorkouts = useMemo(() => {
    const labels = new Map(activeClients.map((c) => [c.athlete_id!, getClientLabel(c)]))
    return [...(portfolioQuery.data?.workouts ?? [])]
      .filter((workout) => labels.has(workout.user_id))
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .slice(0, RECENT_SESSIONS_LIMIT).map((workout) => ({
      ...workout,
      user: { id: workout.user_id, display_name: labels.get(workout.user_id) ?? 'Client' },
    }))
  }, [activeClients, portfolioQuery.data])

  // « Qui a besoin de vous » : mêmes données, aucune requête supplémentaire.
  const watchlist = useMemo(
    () =>
      buildCoachWatchlist({
        relations: (clientsQuery.data ?? []).map((client) => ({ ...client, label: getClientLabel(client) })),
        workouts: portfolioQuery.data?.workouts ?? [],
        programs: portfolioQuery.data?.programs ?? [],
        selfId,
      }),
    [clientsQuery.data, portfolioQuery.data, selfId],
  )

  return {
    clients: clientsQuery.data ?? [],
    recentWorkouts,
    watchlist,
    refetch: () => {
      void clientsQuery.refetch()
      void portfolioQuery.refetch()
    },
    pendingCount: (clientsQuery.data ?? []).filter((c) => c.status === 'pending').length,
    rows,
    selfId,
    isLoading: clientsQuery.isLoading || portfolioQuery.isLoading,
    error: clientsQuery.error ?? portfolioQuery.error ?? null,
  }
}
