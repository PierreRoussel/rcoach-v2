import { useQuery } from '@tanstack/react-query'

import { GET_LAST_TEMPLATE_WORKOUT } from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import {
  buildTemplateSetHistory,
  pickLastMatchingWorkout,
  type HistoricalWorkout,
  type HistoryLine,
  type TemplateSetHistory,
} from '@/lib/workout/template-set-history'
import { useAuth } from '@/lib/nhost/AuthProvider'

type LastTemplateSetHistoryResult = {
  history: TemplateSetHistory
  lastSessionDate: string | null
  isLoading: boolean
}

export function useLastTemplateSetHistory(
  templateId: string | null | undefined,
  options?: { includeRpe?: boolean },
): LastTemplateSetHistoryResult {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id
  const includeRpe = options?.includeRpe ?? true

  const query = useQuery({
    queryKey: ['template-set-history', userId, templateId, includeRpe],
    enabled: isAuthenticated && Boolean(templateId) && Boolean(userId),
    queryFn: async () => {
      try {
        const data = await graphqlRequestWithLineEquipmentFallback<{
          workouts: HistoricalWorkout[]
          workout_templates_by_pk: {
            workout_template_exercises: Array<{
              equipment?: string | null
              exercise: { id: string; equipment?: string | null } | null
            }>
          } | null
        }>(nhost, GET_LAST_TEMPLATE_WORKOUT, { userId: userId!, templateId })

        const templateLines: HistoryLine[] =
          data.workout_templates_by_pk?.workout_template_exercises.flatMap(
            (entry) => {
              const id = entry.exercise?.id
              return id
                ? [{ exerciseId: id, equipment: entry.equipment ?? null }]
                : []
            },
          ) ?? []

        const lastWorkout = pickLastMatchingWorkout(
          data.workouts,
          templateId!,
          templateLines,
        )

        return {
          history: buildTemplateSetHistory(lastWorkout, { includeRpe }),
          lastSessionDate: lastWorkout?.started_at ?? null,
        }
      } catch (error) {
        if (isGraphqlMissingFieldError(error, 'workout_template_id')) {
          return {
            history: new Map(),
            lastSessionDate: null,
          }
        }

        throw error
      }
    },
  })

  return {
    history: query.data?.history ?? new Map(),
    lastSessionDate: query.data?.lastSessionDate ?? null,
    isLoading: query.isLoading,
  }
}
