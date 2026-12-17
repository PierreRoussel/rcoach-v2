import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { EXERCISE_MERGE_MAP_QUERY_KEY } from '@/hooks/useExercises'
import { useMyProfile } from '@/hooks/useProfile'
import {
  ADMIN_APPROVE_EXERCISE_FORK,
  ADMIN_REJECT_EXERCISE_FORK,
  INSERT_EXERCISE_FORK,
  LIST_EXERCISE_CATALOG_CHANGES,
  LIST_PENDING_EXERCISE_FORKS,
  UPDATE_EXERCISE,
  type Exercise,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { isAdminProfile } from '@/lib/profile/roles'
import type { ExerciseForkValues } from '@/lib/workout/exercise-forks'

export type PendingExerciseFork = Exercise & {
  created_at: string
  creator: { id: string; display_name: string | null } | null
  forked_from: (ExerciseForkValues & { id: string }) | null
}

export type ExerciseCatalogChange = {
  id: string
  exercise_id: string
  before: ExerciseForkValues
  after: ExerciseForkValues
  created_at: string
  proposer: { id: string; display_name: string | null } | null
}

const PENDING_FORKS_KEY = ['admin', 'exercise-forks', 'pending'] as const
const CATALOG_CHANGES_KEY = ['admin', 'exercise-catalog-changes'] as const

/**
 * Enregistre la modification d'un exercice :
 * - exercice public → crée (ou met à jour) la copie locale de l'utilisateur ;
 * - exercice personnel (ou copie) → mise à jour directe.
 */
export function useSaveExerciseEdit() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      exercise: Exercise
      existingForkId: string | null
      values: ExerciseForkValues
    }) => {
      const { exercise, existingForkId, values } = input
      const equipmentOptions = Array.from(
        new Set([...(exercise.equipment_options ?? []), values.equipment ?? 'other']),
      )

      const targetId = existingForkId ?? (exercise.is_public ? null : exercise.id)
      if (targetId) {
        const data = await graphqlRequest<{ update_exercises_by_pk: Exercise | null }>(
          nhost,
          UPDATE_EXERCISE,
          { id: targetId, set: values },
        )
        if (!data.update_exercises_by_pk) throw new Error('Exercice introuvable.')
        return data.update_exercises_by_pk
      }

      const data = await graphqlRequest<{ insert_exercises_one: Exercise | null }>(
        nhost,
        INSERT_EXERCISE_FORK,
        {
          object: {
            ...values,
            equipment_options: equipmentOptions,
            forked_from_id: exercise.id,
            is_public: false,
          },
        },
      )
      if (!data.insert_exercises_one) throw new Error('Impossible de créer la copie.')
      return data.insert_exercises_one
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['exercises'] }),
        queryClient.invalidateQueries({ queryKey: ['exercise-content'] }),
      ])
    },
  })
}

export function usePendingExerciseForks() {
  const { nhost, isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()

  return useQuery({
    queryKey: PENDING_FORKS_KEY,
    enabled: isAuthenticated && isAdminProfile(profile),
    queryFn: async () => {
      const data = await graphqlRequest<{ exercises: PendingExerciseFork[] }>(
        nhost,
        LIST_PENDING_EXERCISE_FORKS,
      )
      return data.exercises
    },
  })
}

export function useExerciseCatalogChanges(limit = 20) {
  const { nhost, isAuthenticated } = useAuth()
  const { data: profile } = useMyProfile()

  return useQuery({
    queryKey: [...CATALOG_CHANGES_KEY, limit],
    enabled: isAuthenticated && isAdminProfile(profile),
    queryFn: async () => {
      const data = await graphqlRequest<{
        exercise_catalog_changes: ExerciseCatalogChange[]
      }>(nhost, LIST_EXERCISE_CATALOG_CHANGES, { limit })
      return data.exercise_catalog_changes
    },
  })
}

export function useReviewExerciseFork() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { forkId: string; decision: 'approve' | 'reject' }) => {
      if (input.decision === 'approve') {
        await graphqlRequest(nhost, ADMIN_APPROVE_EXERCISE_FORK, { forkId: input.forkId })
      } else {
        await graphqlRequest(nhost, ADMIN_REJECT_EXERCISE_FORK, { forkId: input.forkId })
      }
      return input
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: PENDING_FORKS_KEY }),
        queryClient.invalidateQueries({ queryKey: CATALOG_CHANGES_KEY }),
        queryClient.invalidateQueries({ queryKey: ['exercises'] }),
        queryClient.invalidateQueries({ queryKey: EXERCISE_MERGE_MAP_QUERY_KEY }),
      ])
    },
  })
}
