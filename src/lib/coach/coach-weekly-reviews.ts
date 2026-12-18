/**
 * SPEC-COACH-010 — page « Bilans de la semaine » : le bilan de chaque client actif,
 * calculé à la volée avec `buildClientWeeklyReview` (aucun calcul dupliqué) et trié
 * avec la logique de « Qui a besoin de vous » (`buildCoachWatchlist`).
 *
 * Données : une requête agrégée par lot de clients (`GET_COACH_WEEKLY_REVIEWS`),
 * bornée à la semaine affichée, la précédente (variation de volume) et 16 semaines
 * d'historique allégé (records). Nutrition et poids ne sont demandés que pour les
 * clients qui les partagent (les permissions Hasura font foi de toute façon).
 */
import { addDays, subWeeks } from 'date-fns'

import {
  dateKey,
  plannedSessionsFromPrograms,
  type InsightMeal,
  type InsightProgram,
  type InsightWeight,
  type InsightWorkout,
} from '@/lib/coach/client-insights'
import { buildClientWeeklyReview, type ClientWeeklyReview } from '@/lib/coach/client-weekly-review'
import { getClientLabel } from '@/lib/coach/client-dashboard'
import { filterClientsByQuery } from '@/lib/coach/client-invitations'
import { resolveCoachDataAccess, type CoachDataAccess } from '@/lib/coach/data-sharing'
import type { WatchItem } from '@/lib/coach/coach-watchlist'
import type { CoachClient } from '@/lib/graphql/operations'
import { macroGramsFromPercentages } from '@/lib/nutrition/tdee'

/** Clients affichés (et chargés) par lot. */
export const WEEKLY_REVIEWS_PAGE_SIZE = 20
/** Historique allégé pour les records : « 4 derniers mois », comme la fiche client. */
export const WEEKLY_REVIEWS_HISTORY_WEEKS = 16
/** Semaine affichée par défaut : la semaine écoulée. */
export const WEEKLY_REVIEWS_DEFAULT_OFFSET = -1

// ---------------------------------------------------------------------------
// Clients et priorité
// ---------------------------------------------------------------------------

export type WeeklyReviewClient = {
  athleteId: string
  label: string
  email: string | null
  access: CoachDataAccess
  /** Signaux « Qui a besoin de vous » du client, null s'il est sur les rails. */
  watch: WatchItem | null
  /** Relation d'origine (recherche par nom / email). */
  relation: CoachClient
}

/**
 * Clients actifs (hors profil sportif du coach), du plus prioritaire au moins
 * prioritaire : l'ordre de la watchlist d'abord, puis les clients sans signal par nom.
 */
export function orderWeeklyReviewClients(
  relations: readonly CoachClient[],
  watchlist: readonly WatchItem[],
  selfId: string | null,
): WeeklyReviewClient[] {
  const rank = new Map<string, number>()
  const watchByAthlete = new Map<string, WatchItem>()
  watchlist.forEach((item, index) => {
    if (item.kind !== 'client' || !item.athleteId) return
    rank.set(item.athleteId, index)
    watchByAthlete.set(item.athleteId, item)
  })
  const seen = new Set<string>()
  const clients: WeeklyReviewClient[] = []
  for (const relation of relations) {
    const athleteId = relation.athlete_id
    if (relation.status !== 'active' || !athleteId || athleteId === selfId || seen.has(athleteId)) continue
    seen.add(athleteId)
    clients.push({
      athleteId,
      label: getClientLabel(relation),
      email: relation.contact_email?.trim() || relation.invited_email?.trim() || null,
      access: resolveCoachDataAccess(relation, false),
      watch: watchByAthlete.get(athleteId) ?? null,
      relation,
    })
  }
  return clients.sort((a, b) => {
    const rankA = rank.get(a.athleteId) ?? Number.POSITIVE_INFINITY
    const rankB = rank.get(b.athleteId) ?? Number.POSITIVE_INFINITY
    if (rankA !== rankB) return rankA - rankB
    return a.label.localeCompare(b.label, 'fr')
  })
}

export type WeeklyReviewFilter = 'all' | 'priority'

/** Recherche (nom ou email, sans accents) et filtre « à voir en priorité ». */
export function filterWeeklyReviewClients(
  clients: readonly WeeklyReviewClient[],
  query: string,
  filter: WeeklyReviewFilter,
): WeeklyReviewClient[] {
  const scoped = filter === 'priority' ? clients.filter((client) => client.watch != null) : clients
  const matches = new Set(filterClientsByQuery(scoped.map((client) => client.relation), query))
  return scoped.filter((client) => matches.has(client.relation))
}

/** Découpe en lots fixes (l'ordre de priorité fait foi : un lot ne change pas avec la recherche). */
export function chunkIds(ids: readonly string[], size = WEEKLY_REVIEWS_PAGE_SIZE): string[][] {
  const chunks: string[][] = []
  for (let index = 0; index < ids.length; index += size) chunks.push(ids.slice(index, index + size))
  return chunks
}

// ---------------------------------------------------------------------------
// Requête et regroupement
// ---------------------------------------------------------------------------

export type WeeklyReviewsVariables = {
  athleteIds: string[]
  nutritionIds: string[]
  weightIds: string[]
  /** Lundi de la semaine précédente (variation de volume). */
  from: string
  /** Lendemain du lundi suivant (tolérance ±1 jour des séances prévues). */
  until: string
  historyFrom: string
  weekStart: string
  mealsFrom: string
  mealsTo: string
}

/** Variables de `GET_COACH_WEEKLY_REVIEWS` pour la semaine qui commence `monday` (heure locale). */
export function weeklyReviewsVariables(monday: Date, clients: readonly WeeklyReviewClient[]): WeeklyReviewsVariables {
  return {
    athleteIds: clients.map((client) => client.athleteId),
    nutritionIds: clients.filter((client) => client.access.nutrition).map((client) => client.athleteId),
    weightIds: clients.filter((client) => client.access.bodyMetrics).map((client) => client.athleteId),
    from: addDays(monday, -7).toISOString(),
    until: addDays(monday, 8).toISOString(),
    historyFrom: subWeeks(monday, WEEKLY_REVIEWS_HISTORY_WEEKS).toISOString(),
    weekStart: monday.toISOString(),
    mealsFrom: dateKey(monday),
    mealsTo: dateKey(addDays(monday, 6)),
  }
}

type WithUser<T> = T & { user_id: string }

/** Séance de l'historique : seulement ce qu'il faut pour les records. */
export type WeeklyReviewHistoryWorkout = {
  id: string
  user_id: string
  started_at: string
  program_session_id?: string | null
  workout_exercises: Array<{
    exercise?: { name: string } | null
    sets: Array<{ weight_kg: number | null; reps: number | null; set_type: string }>
  }>
}

export type WeeklyReviewsResponse = {
  workouts: Array<WithUser<InsightWorkout>>
  history: WeeklyReviewHistoryWorkout[]
  meal_log_entries: Array<WithUser<InsightMeal>>
  nutrition_settings: Array<{
    user_id: string
    daily_calorie_target: number | null
    protein_pct: number | string | null
  }>
  weight_entries: Array<{ user_id: string; weight_kg: number | string; logged_at: string }>
  weight_before: Array<{ user_id: string; weight_kg: number | string; logged_at: string }>
}

export type ClientWeekData = {
  workouts: InsightWorkout[]
  meals: InsightMeal[]
  weights: InsightWeight[]
  calorieTarget: number | null
  proteinTargetG: number | null
}

/** Objectif de protéines (g/j) dérivé de la cible calorique et de la part protéines. */
export function proteinTargetFromSettings(
  settings: { daily_calorie_target: number | null; protein_pct: number | string | null } | null | undefined,
): number | null {
  const kcal = settings?.daily_calorie_target ?? null
  const pct = Number(settings?.protein_pct)
  if (!kcal || !Number.isFinite(pct) || pct <= 0) return null
  return macroGramsFromPercentages(kcal, 0, pct, 0).proteinG
}

function historyToInsight(workout: WeeklyReviewHistoryWorkout): InsightWorkout {
  return {
    id: workout.id,
    started_at: workout.started_at,
    program_session_id: workout.program_session_id ?? null,
    workout_exercises: workout.workout_exercises.map((entry) => ({
      exercise: entry.exercise ? { name: entry.exercise.name, muscle_group: null } : null,
      sets: entry.sets,
    })),
  }
}

/** Regroupe la réponse agrégée par athlète. */
export function groupWeeklyReviewsResponse(response: WeeklyReviewsResponse): Map<string, ClientWeekData> {
  const byAthlete = new Map<string, ClientWeekData>()
  const entry = (userId: string) => {
    let data = byAthlete.get(userId)
    if (!data) {
      data = { workouts: [], meals: [], weights: [], calorieTarget: null, proteinTargetG: null }
      byAthlete.set(userId, data)
    }
    return data
  }
  for (const { user_id, ...workout } of response.workouts) entry(user_id).workouts.push(workout)
  for (const workout of response.history) entry(workout.user_id).workouts.push(historyToInsight(workout))
  for (const { user_id, ...meal } of response.meal_log_entries) entry(user_id).meals.push(meal)
  for (const settings of response.nutrition_settings) {
    const data = entry(settings.user_id)
    data.calorieTarget = settings.daily_calorie_target ?? null
    data.proteinTargetG = proteinTargetFromSettings(settings)
  }
  for (const weight of [...response.weight_before, ...response.weight_entries]) {
    entry(weight.user_id).weights.push({ weight_kg: Number(weight.weight_kg), logged_at: weight.logged_at })
  }
  return byAthlete
}

const EMPTY_WEEK: ClientWeekData = { workouts: [], meals: [], weights: [], calorieTarget: null, proteinTargetG: null }

/** Bilan d'un client pour la semaine `monday`, avec le calcul de la fiche client. */
export function buildWeeklyReviewForClient(params: {
  client: Pick<WeeklyReviewClient, 'athleteId' | 'access'>
  data: ClientWeekData | undefined
  programs: ReadonlyArray<InsightProgram & { athlete_id: string }>
  monday: Date
  now?: Date
}): ClientWeeklyReview {
  const data = params.data ?? EMPTY_WEEK
  return buildClientWeeklyReview({
    weekOf: params.monday,
    workouts: data.workouts,
    planned: plannedSessionsFromPrograms(
      params.programs.filter((program) => program.athlete_id === params.client.athleteId),
    ),
    meals: data.meals,
    weights: data.weights,
    calorieTarget: data.calorieTarget,
    proteinTargetG: data.proteinTargetG,
    access: params.client.access,
    now: params.now,
  })
}
