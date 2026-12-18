import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  DELETE_COACH_CLIENT,
  DELETE_PROGRAM_EXERCISE,
  GET_PROGRAM,
  GET_WORKOUT_TEMPLATE,
  INSERT_COACH_CLIENT,
  INSERT_PROGRAM,
  INSERT_PROGRAM_DAY,
  INSERT_PROGRAM_EXERCISE,
  LIST_CLIENT_WORKOUTS,
  LIST_CLIENTS_LAST_WORKOUT,
  LIST_MY_COACH_CLIENTS,
  LIST_MY_PROGRAMS,
  UPDATE_COACH_CLIENT_STATUS,
  UPDATE_PROGRAM,
  type ClientWorkout,
  type CoachClient,
  type Program,
  type WorkoutTemplate,
} from '@/lib/graphql/operations'
import { programDayFromTemplateSnapshot } from '@/lib/coach/program-day-from-template'
import { buildProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { postNhostFunction } from '@/lib/nhost/function-request'
import { normalizeInviteEmail } from '@/lib/coach/client-invitations'
import { describeActionError } from '@/lib/ui/query-error'

/** Colonnes opt-in : absentes tant que la migration n'est pas appliquée. */
const SHARING_FIELDS = ['share_body_metrics', 'share_nutrition', 'sharing_requested_at'] as const

export function useCoachClients() {
  const { nhost, isAuthenticated, user } = useAuth()
  const userId = user?.id

  return useQuery({
    queryKey: ['coach', 'clients', userId],
    enabled: isAuthenticated && Boolean(userId),
    queryFn: async () => {
      let data: { coach_clients: CoachClient[] }
      try {
        data = await graphqlRequest<{ coach_clients: CoachClient[] }>(nhost, LIST_MY_COACH_CLIENTS)
      } catch (error) {
        // Front servi avant la migration opt-in : on relit sans les colonnes de partage
        // (rien n'est alors partagé, comme le veut le défaut).
        const missing = SHARING_FIELDS.some((field) => isGraphqlMissingFieldError(error, field))
        if (!missing) throw error
        data = await graphqlRequest<{ coach_clients: CoachClient[] }>(
          nhost,
          SHARING_FIELDS.reduce((query, field) => query.replace(new RegExp(`\\s+${field}\\b`), ''), LIST_MY_COACH_CLIENTS),
        )
      }
      return data.coach_clients.filter(
        (client) => client.coach_id === nhost.getUserSession()?.user?.id,
      )
    },
  })
}

/** Opt-in athlète : le coach demande le partage des données de santé (1 fois / 7 jours). */
export function useRequestCoachSharing() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (clientId: string) => {
      const token = nhost.getUserSession()?.accessToken
      if (!token) throw new Error('Session expirée, reconnectez-vous.')
      return postNhostFunction<{ ok: true; requestedAt: string; emailed: boolean }>(
        token,
        'coach-invite-respond',
        { action: 'request-sharing', clientId },
      )
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'clients'] })
    },
  })
}

export type InviteEmailResult =
  | { sent: true }
  | { sent: false; error: string }

/** Sends (or re-sends) the invitation email for a pending relation. */
async function sendCoachInviteEmail(
  accessToken: string | null | undefined,
  clientId: string,
): Promise<InviteEmailResult> {
  if (!accessToken) {
    return { sent: false, error: 'Session expirée, reconnectez-vous.' }
  }
  try {
    await postNhostFunction<{ ok: true }>(accessToken, 'coach-invite', { clientId })
    return { sent: true }
  } catch (error) {
    return {
      sent: false,
      error: describeActionError(error, "L'email n'a pas pu être envoyé."),
    }
  }
}

export function useInviteCoachClient() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (invitedEmail: string) => {
      const data = await graphqlRequest<{
        insert_coach_clients_one: CoachClient
      }>(nhost, INSERT_COACH_CLIENT, {
        object: {
          invited_email: normalizeInviteEmail(invitedEmail),
          status: 'pending',
        },
      })
      const client = data.insert_coach_clients_one
      const email = await sendCoachInviteEmail(
        nhost.getUserSession()?.accessToken,
        client.id,
      )
      return { client, email }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'clients'] })
    },
  })
}

export function useResendCoachInvite() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (clientId: string) => {
      const result = await sendCoachInviteEmail(
        nhost.getUserSession()?.accessToken,
        clientId,
      )
      if (!result.sent) throw new Error(result.error)
      return result
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'clients'] })
    },
  })
}

export function useDeleteCoachClient() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const data = await graphqlRequest<{
        delete_coach_clients_by_pk: { id: string } | null
      }>(nhost, DELETE_COACH_CLIENT, { id })
      if (!data.delete_coach_clients_by_pk) {
        throw new Error('Archivez ce client avant de le supprimer.')
      }
      return data.delete_coach_clients_by_pk
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'clients'] })
    },
  })
}

export function useUpdateCoachClientStatus() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string
      status: 'pending' | 'active' | 'archived'
    }) => {
      const data = await graphqlRequest<{
        update_coach_clients_by_pk: { id: string; status: string }
      }>(nhost, UPDATE_COACH_CLIENT_STATUS, { id, status })
      return data.update_coach_clients_by_pk
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'clients'] })
    },
  })
}

export function useCoachPrograms() {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['coach', 'programs'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        programs: Program[]
      }>(nhost, LIST_MY_PROGRAMS)
      return data.programs
    },
  })
}

export function useProgram(programId: string) {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['coach', 'programs', programId],
    enabled: isAuthenticated && Boolean(programId),
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        programs_by_pk: Program | null
      }>(nhost, GET_PROGRAM, { id: programId })
      return data.programs_by_pk
    },
  })
}

export function useCreateProgram() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      name: string
      description?: string
      isTemplate?: boolean
    }) => {
      const data = await graphqlRequest<{ insert_programs_one: Program }>(
        nhost,
        INSERT_PROGRAM,
        {
          object: {
            name: input.name,
            description: input.description ?? null,
            is_template: input.isTemplate ?? true,
          },
        },
      )
      return data.insert_programs_one
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'programs'] })
    },
  })
}

export function useUpdateProgram() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      id,
      changes,
    }: {
      id: string
      changes: { name?: string; description?: string; is_template?: boolean }
    }) => {
      const data = await graphqlRequest<{ update_programs_by_pk: Program }>(
        nhost,
        UPDATE_PROGRAM,
        { id, changes },
      )
      return data.update_programs_by_pk
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'programs'] })
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', variables.id],
      })
    },
  })
}

export function useAddProgramDay() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      programId,
      name,
      sortOrder,
    }: {
      programId: string
      name: string
      sortOrder: number
    }) => {
      const data = await graphqlRequest<{
        insert_program_days_one: { id: string; name: string }
      }>(nhost, INSERT_PROGRAM_DAY, {
        object: { program_id: programId, name, sort_order: sortOrder },
      })
      return data.insert_program_days_one
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', variables.programId],
      })
      await queryClient.invalidateQueries({ queryKey: ['coach', 'programs'] })
    },
  })
}

export function useAddProgramExercise() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      programId: _programId,
      programDayId,
      exerciseId,
      sortOrder,
      targetSets,
      targetReps,
      equipment,
      trackingMode,
    }: {
      programId: string
      programDayId: string
      exerciseId: string
      sortOrder: number
      targetSets?: number
      targetReps?: string
      /** Équipement de la ligne (chip ou défaut catalogue) — colonne NOT NULL. */
      equipment: string
      /** Mode de suivi de la ligne ; `auto` = suit le catalogue — colonne NOT NULL. */
      trackingMode?: string | null
    }) => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        insert_program_exercises_one: { id: string }
      }>(nhost, INSERT_PROGRAM_EXERCISE, {
        object: {
          program_day_id: programDayId,
          exercise_id: exerciseId,
          sort_order: sortOrder,
          target_sets: targetSets ?? null,
          target_reps: targetReps ?? null,
          equipment,
          tracking_mode: trackingMode ?? 'auto',
        },
      })
      return data.insert_program_exercises_one
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', variables.programId],
      })
    },
  })
}

export function useRemoveProgramExercise() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      programId: _programId,
      programExerciseId,
    }: {
      programId: string
      programExerciseId: string
    }) => {
      await graphqlRequest(nhost, DELETE_PROGRAM_EXERCISE, {
        id: programExerciseId,
      })
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', variables.programId],
      })
    },
  })
}

export function useClientWorkouts(limit = 50) {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['coach', 'client-workouts', limit],
    enabled: isAuthenticated,
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{ workouts: ClientWorkout[] }>(
        nhost,
        LIST_CLIENT_WORKOUTS,
        { limit },
      )
      return data.workouts
    },
  })
}

/** P2-09 — dernière séance par athlète (non tronquée par une limite globale). */
export function useClientsLastWorkout(athleteIds: string[]) {
  const { nhost, isAuthenticated } = useAuth()
  const ids = [...athleteIds].sort()

  return useQuery({
    queryKey: ['coach', 'clients-last-workout', ids],
    enabled: isAuthenticated && ids.length > 0,
    queryFn: async () => {
      const data = await graphqlRequest<{
        workouts: Array<{ id: string; started_at: string; user_id: string }>
      }>(nhost, LIST_CLIENTS_LAST_WORKOUT, { athleteIds: ids })
      return data.workouts
    },
  })
}

export function computeWeeklyVolumeByClient(workouts: ClientWorkout[]) {
  const byClient = new Map<
    string,
    { name: string; volume: number; sessions: number }
  >()

  for (const workout of workouts) {
    const clientId = workout.user.id
    const existing = byClient.get(clientId) ?? {
      name: workout.user.display_name,
      volume: 0,
      sessions: 0,
    }

    let workoutVolume = 0
    for (const we of workout.workout_exercises) {
      for (const set of we.sets) {
        if (set.set_type === 'warmup') continue
        if (set.weight_kg != null && set.reps != null) {
          workoutVolume += set.weight_kg * set.reps
        }
      }
    }

    existing.volume += workoutVolume
    existing.sessions += 1
    byClient.set(clientId, existing)
  }

  return [...byClient.values()].sort((a, b) => b.volume - a.volume)
}

/**
 * Programme « template » : ajoute un jour à partir d'un modèle de séance
 * (import photo / texte / Excel), avec ses exercices et séries cibles.
 */
export function useAddProgramDayFromTemplate() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      programId,
      workoutTemplateId,
      sortOrder,
    }: {
      programId: string
      workoutTemplateId: string
      sortOrder: number
    }) => {
      const templateData = await graphqlRequestWithLineEquipmentFallback<{
        workout_templates_by_pk: WorkoutTemplate | null
      }>(nhost, GET_WORKOUT_TEMPLATE, { id: workoutTemplateId })
      const template = templateData.workout_templates_by_pk
      if (!template) throw new Error('Modèle de séance introuvable.')

      const draft = programDayFromTemplateSnapshot(buildProgramTemplateSnapshot(template))
      const dayData = await graphqlRequest<{
        insert_program_days_one: { id: string; name: string }
      }>(nhost, INSERT_PROGRAM_DAY, {
        object: { program_id: programId, name: draft.name, sort_order: sortOrder },
      })
      const day = dayData.insert_program_days_one

      for (const [index, exercise] of draft.exercises.entries()) {
        await graphqlRequestWithLineEquipmentFallback<{
          insert_program_exercises_one: { id: string }
        }>(nhost, INSERT_PROGRAM_EXERCISE, {
          object: {
            program_day_id: day.id,
            exercise_id: exercise.exerciseId,
            sort_order: index,
            target_sets: exercise.targetSets,
            target_reps: exercise.targetReps,
            equipment: exercise.equipment,
          },
        })
      }
      return day
    },
    onSettled: async (_data, _error, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'programs', variables.programId] })
      await queryClient.invalidateQueries({ queryKey: ['coach', 'programs'] })
    },
  })
}
