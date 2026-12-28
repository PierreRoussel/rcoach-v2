import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useNutritionSettings } from '@/hooks/useNutritionSettings'
import { useWeightEntries } from '@/hooks/useWeightEntries'
import {
  WEEK_RECAP_MEALS,
  WEEK_RECAP_WORKOUTS,
  type WorkoutSummary,
} from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { parseDateKey } from '@/lib/nutrition/dates'
import type { PersonalRecordHit } from '@/lib/stats/personal-records'
import type { RecapWeek } from '@/lib/stats/recap-week'
import {
  buildWeekNutrition,
  buildWeekRecords,
  buildWeekTraining,
  buildWeekWeight,
  weekWorkouts,
  type WeekMeal,
  type WeekNutrition,
  type WeekTraining,
} from '@/lib/stats/week-recap'
import { fetchRecordHistory } from '@/lib/workout/record-history'

export type RecapBlock<Data> =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; data: Data }

export type WeekRecapNutrition = WeekNutrition & {
  /** Objectif actuel ; null si la diète n'est pas configurée. */
  calorieTarget: number | null
}

/** Une donnée manquante ou en erreur n'est jamais rendue comme un zéro. */
function toBlock<Data>(data: Data | undefined, queries: UseQueryResult<unknown>[]): RecapBlock<Data> {
  if (data !== undefined) return { status: 'ready', data }
  // Hors ligne sans cache, React Query met la lecture en pause : ce n'est pas un chargement.
  const blocked = queries.filter((query) => query.isError || query.fetchStatus === 'paused')
  if (blocked.length === 0) return { status: 'loading' }
  return {
    status: 'error',
    retry: () => {
      for (const query of blocked) void query.refetch()
    },
  }
}

export type WeekRecap = {
  /** Séances de la semaine, pour les noms d'exercices. */
  workouts: WorkoutSummary[]
  training: RecapBlock<WeekTraining>
  records: RecapBlock<PersonalRecordHit[]>
  nutrition: RecapBlock<WeekRecapNutrition>
  weight: RecapBlock<ReturnType<typeof buildWeekWeight>>
}

const NO_WORKOUTS: WorkoutSummary[] = []

/** Récap de la semaine de l'athlète connecté ; `todayKey` : jour local, `yyyy-MM-dd`. */
export function useWeekRecap(week: RecapWeek, todayKey: string): WeekRecap {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  const enabled = isAuthenticated && Boolean(userId)

  const workoutsQuery = useQuery({
    // Sous `workouts` : relu après chaque séance terminée, modifiée, supprimée, importée ou synchronisée.
    queryKey: ['workouts', 'week-recap', userId, week.startKey],
    enabled,
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{ workouts: WorkoutSummary[] }>(
        nhost,
        WEEK_RECAP_WORKOUTS,
        { userId, start: week.previousStart.toISOString(), end: week.end.toISOString() },
      )
      return data.workouts
    },
  })
  const allWorkouts = workoutsQuery.data
  const own = useMemo(
    () => (allWorkouts ? weekWorkouts(allWorkouts, week) : undefined),
    [allWorkouts, week],
  )

  const lines = own?.flatMap((workout) => workout.workout_exercises) ?? []
  const exerciseIds = [...new Set(lines.flatMap(({ exercise }) => exercise?.id ?? []))].sort()
  const historyQuery = useQuery({
    queryKey: ['workouts', 'week-recap-records', userId, week.startKey, exerciseIds],
    enabled: enabled && exerciseIds.length > 0,
    staleTime: 60_000,
    // Déjà 5 s d'attente au plus : « Réessayer » plutôt qu'une seconde attente silencieuse.
    retry: false,
    queryFn: () =>
      fetchRecordHistory(nhost, userId!, {
        started_at: week.start.toISOString(),
        workout_exercises: lines,
      }),
  })
  const hasExercises = exerciseIds.length > 0
  const history = historyQuery.data
  const records = useMemo(() => {
    if (!own) return undefined
    if (!hasExercises) return []
    return history && buildWeekRecords(own, history, week)
  }, [hasExercises, history, own, week])

  const mealsQuery = useQuery({
    // Sous `nutrition-log-history` : relu après chaque repas ajouté, modifié ou synchronisé.
    queryKey: ['nutrition-log-history', 'week-recap', userId, week.startKey],
    enabled,
    queryFn: async () => {
      const data = await graphqlRequest<{ meal_log_entries: WeekMeal[] }>(nhost, WEEK_RECAP_MEALS, {
        userId,
        from: week.dayKeys[0],
        to: week.dayKeys[6],
      })
      return data.meal_log_entries
    },
  })
  const settingsQuery = useNutritionSettings()
  const meals = mealsQuery.data
  // `null` : réglages lus mais jamais renseignés ; `undefined` : pas encore lus.
  const settings = settingsQuery.data
  const nutrition = useMemo(
    () =>
      meals && settings !== undefined
        ? {
            ...buildWeekNutrition(meals, week, parseDateKey(todayKey)),
            calorieTarget: settings?.onboarded_at ? settings.daily_calorie_target : null,
          }
        : undefined,
    [meals, settings, todayKey, week],
  )

  const weightQuery = useWeightEntries()
  const weighIns = weightQuery.data
  const weight = useMemo(
    () => (weighIns ? buildWeekWeight(weighIns, week) : undefined),
    [weighIns, week],
  )
  const training = useMemo(
    () => (allWorkouts ? buildWeekTraining(allWorkouts, week) : undefined),
    [allWorkouts, week],
  )

  return {
    workouts: own ?? NO_WORKOUTS,
    training: toBlock(training, [workoutsQuery]),
    records: toBlock(records, own ? [historyQuery] : [workoutsQuery]),
    nutrition: toBlock(nutrition, [mealsQuery, settingsQuery]),
    weight: toBlock(weight, [weightQuery]),
  }
}
