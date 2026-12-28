import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  GET_LAST_EXERCISE_PERFORMANCE,
  GET_LAST_EXERCISE_PERFORMANCE_FOR_EQUIPMENT,
  INSERT_EXERCISE,
  LIST_ALL_EXERCISES,
  type Exercise,
} from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { isLineEquipmentSchemaError } from '@/lib/graphql/line-equipment-schema'
import { graphqlRequest } from '@/lib/graphql/request'
import { fetchExerciseMergeMap } from '@/lib/graphql/exercise-merge-map-request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import {
  summarizePerformance,
  type PerformanceSummary,
} from '@/lib/workout/progressive-overload'
import { requestExerciseContentEnrichment } from '@/lib/workout/enrich-exercise-content'
import {
  exerciseMatchesTextQuery,
  stripEquipmentSuffix,
} from '@/lib/workout/exercise-equipment-family'
import {
  exerciseOptionsIncludeEquipment,
  normalizeInstanceEquipment,
} from '@/lib/workout/exercise-instance-key'
import { pickLastExercisePerformanceRow } from '@/lib/workout/last-exercise-performance'
import { resolveExerciseDisplayName } from '@/lib/workout/translate-exercise-name'
import { useAuth } from '@/lib/nhost/AuthProvider'

type LastExercisePerformanceRow = {
  workout: { title: string; started_at: string }
  equipment: string | null
  /** Mode de suivi de la ligne ; `auto` (ou absent) → mode catalogue. */
  tracking_mode?: string | null
  exercise: {
    name: string
    equipment: string | null
    tracking_mode?: string | null
  }
  sets: Array<{
    set_index: number
    set_type: string
    weight_kg: number | null
    reps: number | null
    rpe: number | null
    duration_seconds: number | null
    distance_km: number | null
  }>
}

/** Mode de suivi de ligne, repli catalogue quand la ligne est en `auto`. */
export function resolveLineTrackingMode(
  lineTrackingMode: string | null | undefined,
  catalogTrackingMode: string | null | undefined,
): string | null {
  if (lineTrackingMode && lineTrackingMode !== 'auto') {
    return lineTrackingMode
  }
  return catalogTrackingMode ?? null
}

function toPerformanceSummary(
  row: LastExercisePerformanceRow,
): PerformanceSummary {
  return summarizePerformance(
    row.workout.title,
    row.workout.started_at,
    row.sets,
    {
      name: row.exercise.name,
      equipment: row.equipment ?? row.exercise.equipment,
      tracking_mode: resolveLineTrackingMode(row.tracking_mode, row.exercise.tracking_mode),
    },
  )
}

const LEGACY_OPTIONAL_EXERCISE_FIELDS = [
  'equipment_options',
  'forked_from_id',
  'fork_status',
] as const

export function useAllExercises(options?: { enabled?: boolean }) {
  const { nhost, isAuthenticated } = useAuth()
  const enabled = options?.enabled ?? true

  return useQuery({
    queryKey: ['exercises', 'all'],
    enabled: isAuthenticated && enabled,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      try {
        const data = await graphqlRequest<{ exercises: Exercise[] }>(
          nhost,
          LIST_ALL_EXERCISES,
        )
        return data.exercises
      } catch (error) {
        const legacyFields = LEGACY_OPTIONAL_EXERCISE_FIELDS.filter((field) =>
          isGraphqlMissingFieldError(error, field),
        )
        if (legacyFields.length === 0) {
          throw error
        }

        // Schéma pas encore migré : on retire les colonnes récentes (options
        // d'équipement, copies locales) plutôt que de casser le catalogue.
        const legacyQuery = LEGACY_OPTIONAL_EXERCISE_FIELDS.reduce(
          (query, field) => query.replace(new RegExp(`^\\s*${field}\\r?\\n`, 'gm'), ''),
          LIST_ALL_EXERCISES,
        )
        const data = await graphqlRequest<{ exercises: Exercise[] }>(
          nhost,
          legacyQuery,
        )
        return data.exercises
      }
    },
  })
}


export const EXERCISE_MERGE_MAP_QUERY_KEY = ['exercise-merge-map'] as const

export function useExerciseMergeMap() {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: EXERCISE_MERGE_MAP_QUERY_KEY,
    enabled: isAuthenticated,
    staleTime: 24 * 60 * 60_000,
    queryFn: () =>
      fetchExerciseMergeMap(<T,>(query: string) => graphqlRequest<T>(nhost, query)),
  })
}

export function useCreateExercise() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      name: string
      muscle_group: string
      equipment: string
      is_public?: boolean
      tracking_mode?: string
      description_fr?: string | null
      demo_poster_file_id?: string | null
    }) => {
      // Contenu fourni par l'utilisateur : pas d'enrichissement automatique qui l'écraserait.
      const customContent = Boolean(input.description_fr?.trim() || input.demo_poster_file_id)
      const contentFields = customContent
        ? {
            description_fr: input.description_fr?.trim() || null,
            demo_poster_file_id: input.demo_poster_file_id ?? null,
            content_status: 'partial',
          }
        : { content_status: 'pending' }
      try {
        const data = await graphqlRequest<{ insert_exercises_one: Exercise | null }>(
          nhost,
          INSERT_EXERCISE,
          {
            object: {
              name: input.name,
              muscle_group: input.muscle_group,
              equipment: input.equipment,
              is_public: input.is_public ?? false,
              tracking_mode: input.tracking_mode ?? 'auto',
              ...contentFields,
            },
          },
        )
        return data.insert_exercises_one
      } catch (error) {
        if (!isGraphqlMissingFieldError(error, 'equipment_options')) {
          throw error
        }

        const legacyMutation = INSERT_EXERCISE.replace(
          /^\s*equipment_options\r?\n/gm,
          '',
        )
        const data = await graphqlRequest<{ insert_exercises_one: Exercise | null }>(
          nhost,
          legacyMutation,
          {
            object: {
              name: input.name,
              muscle_group: input.muscle_group,
              equipment: input.equipment,
              is_public: input.is_public ?? false,
              tracking_mode: input.tracking_mode ?? 'auto',
              ...contentFields,
            },
          },
        )
        return data.insert_exercises_one
      }
    },
    onSuccess: (exercise) => {
      if (exercise) {
        if (exercise.content_status === 'pending') {
          void requestExerciseContentEnrichment(nhost, exercise.id)
        }
        queryClient.setQueryData<Exercise[]>(['exercises', 'all'], (current) => {
          if (!current) {
            return [exercise]
          }

          if (current.some((item) => item.id === exercise.id)) {
            return current
          }

          return [exercise, ...current]
        })

        void queryClient.invalidateQueries({ queryKey: ['exercise-content', exercise.id] })
      }

      void queryClient.invalidateQueries({ queryKey: ['exercises'] })
    },
  })
}

export function useLastExercisePerformance(
  exerciseId: string | undefined,
  equipment?: string | null,
) {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  const normalizedEquipment =
    equipment != null && equipment.trim() !== ''
      ? normalizeInstanceEquipment(equipment)
      : null

  return useQuery({
    queryKey: ['exercise-performance', userId, exerciseId, normalizedEquipment],
    enabled: isAuthenticated && Boolean(userId) && Boolean(exerciseId),
    queryFn: async (): Promise<PerformanceSummary | null> => {
      if (normalizedEquipment) {
        try {
          const exact = await graphqlRequest<{
            workout_exercises: LastExercisePerformanceRow[]
          }>(nhost, GET_LAST_EXERCISE_PERFORMANCE_FOR_EQUIPMENT, {
            userId,
            exerciseId,
            equipment: normalizedEquipment,
          })
          const last = exact.workout_exercises[0]
          if (last) {
            return toPerformanceSummary(last)
          }
        } catch (error) {
          if (!isLineEquipmentSchemaError(error)) {
            throw error
          }
        }
      }

      const data = await graphqlRequestWithLineEquipmentFallback<{
        workout_exercises: LastExercisePerformanceRow[]
      }>(nhost, GET_LAST_EXERCISE_PERFORMANCE, {
        userId,
        exerciseId,
      })

      const last = pickLastExercisePerformanceRow(
        data.workout_exercises,
        normalizedEquipment,
      )
      if (!last) {
        return null
      }

      return toPerformanceSummary(last)
    },
  })
}

export function filterExercises(
  exercises: Exercise[],
  query: string,
  muscleGroup: string | 'all',
) {
  return exercises.filter((exercise) => {
    if (muscleGroup !== 'all' && exercise.muscle_group !== muscleGroup) {
      return false
    }

    const textMatch = exerciseMatchesTextQuery(exercise, query)
    const equipMatch = exerciseOptionsIncludeEquipment(exercise, query)
    const baseMatch =
      query.trim().length > 0 &&
      stripEquipmentSuffix(exercise.name).toLowerCase().includes(query.trim().toLowerCase())

    return textMatch || equipMatch || baseMatch
  })
}

export { resolveExerciseDisplayName }
