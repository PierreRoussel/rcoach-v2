import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { DoneWorkoutLine } from '@/lib/coach/prescription-diff'
import type { ProgramProgressWorkout } from '@/lib/coach/program-overview'
import { toProgramSessionError } from '@/lib/coach/program-session-errors'
import { buildProgramTemplateSnapshot, type ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import type { ProgramSessionSlotInput } from '@/lib/coach/program-builder'
import {
  DELETE_PROGRAM_SESSION,
  GET_PROGRAM,
  GET_WORKOUT_TEMPLATE,
  INSERT_PROGRAM,
  INSERT_PROGRAM_SESSION_ONE,
  INSERT_PROGRAM_SESSIONS,
  LIST_ASSIGNED_COACH_PROGRAMS,
  LIST_COACH_PROGRAM_PROGRESS,
  LIST_PRESCRIBED_WORKOUT_OUTCOMES,
  LIST_PROGRAM_WORKOUTS,
  UPDATE_PROGRAM,
  UPDATE_PROGRAM_SESSION,
  type Program,
  type ProgramSession,
} from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
import {
  isGraphqlMissingFieldError,
  stripNullishFields,
} from '@/lib/graphql/schema-errors'
import { useAuth } from '@/lib/nhost/AuthProvider'

function omitTimeLocal<T extends { time_local?: unknown }>(object: T): Omit<T, 'time_local'> {
  const next = { ...object }
  delete next.time_local
  return next
}

export function useAssignedCoachPrograms() {
  const { nhost, isAuthenticated, user } = useAuth()

  return useQuery({
    queryKey: ['coach-programs', 'assigned', user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        programs: Program[]
      }>(nhost, LIST_ASSIGNED_COACH_PROGRAMS, { athleteId: user?.id })
      return data.programs
    },
  })
}

/** Séances réalisées des programmes listés (progression sur la page Programmes). */
export function useCoachProgramProgress(programIds: string[]) {
  const { nhost, isAuthenticated } = useAuth()
  const key = [...programIds].sort()

  return useQuery({
    queryKey: ['coach-programs', 'progress', key],
    enabled: isAuthenticated && key.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const data = await graphqlRequest<{ workouts: ProgramProgressWorkout[] }>(
        nhost,
        LIST_COACH_PROGRAM_PROGRESS,
        { programIds: key },
      )
      return data.workouts
    },
  })
}

export function useProgramWorkouts(programId: string) {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['coach-programs', programId, 'workouts'],
    enabled: isAuthenticated && Boolean(programId),
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        workouts: Array<{
          id: string
          program_session_id: string | null
          started_at: string
          workout_exercises: Array<{
            equipment?: string | null
            exercise: { muscle_group: string | null; equipment?: string | null }
            sets: Array<{
              weight_kg: number | null
              reps: number | null
              set_type: string
            }>
          }>
        }>
      }>(nhost, LIST_PROGRAM_WORKOUTS, { programId })
      return data.workouts
    },
  })
}

export function useCreateCoachProgram() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      name: string
      description?: string
      athleteId: string | null
      durationWeeks: number
      startDate: string
      status?: 'draft' | 'active'
      sessions: ProgramSessionSlotInput[]
    }) => {
      const programData = await graphqlRequest<{ insert_programs_one: Program }>(
        nhost,
        INSERT_PROGRAM,
        {
          object: {
            name: input.name.trim(),
            description: input.description?.trim() || null,
            is_template: false,
            athlete_id: input.athleteId,
            duration_weeks: input.durationWeeks,
            start_date: input.startDate,
            status: input.status ?? 'active',
          },
        },
      )

      const program = programData.insert_programs_one

      if (input.sessions.length > 0) {
        const objects = input.sessions.map((session) =>
          stripNullishFields(
            {
              program_id: program.id,
              week_index: session.weekIndex,
              day_of_week: session.dayOfWeek,
              workout_template_id: session.workoutTemplateId,
              sort_order: session.sortOrder ?? 0,
              template_snapshot: session.templateSnapshot,
              time_local: session.timeLocal ?? null,
            },
            ['time_local'],
          ),
        )

        try {
          await graphqlRequest(nhost, INSERT_PROGRAM_SESSIONS, { objects })
        } catch (error) {
          if (!isGraphqlMissingFieldError(error, 'time_local')) {
            throw error
          }

          await graphqlRequest(nhost, INSERT_PROGRAM_SESSIONS, {
            objects: objects.map((object) => omitTimeLocal(object)),
          })
        }
      }

      return program
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'programs'] })
      await queryClient.invalidateQueries({ queryKey: ['coach-programs'] })
    },
  })
}

export function useAssignProgramSession() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      programId,
      weekIndex,
      dayOfWeek,
      workoutTemplateId,
      sortOrder = 0,
      timeLocal = null,
      templateSnapshot = null,
    }: {
      programId: string
      weekIndex: number
      dayOfWeek: number
      workoutTemplateId: string
      sortOrder?: number
      timeLocal?: string | null
      /** Copie déjà figée (séance retirée puis remise) ; sinon lue depuis le modèle. */
      templateSnapshot?: ProgramTemplateSnapshot | null
    }) => {
      let snapshot = templateSnapshot
      if (!snapshot) {
        const templateData = await graphqlRequestWithLineEquipmentFallback<{
          workout_templates_by_pk: Parameters<typeof buildProgramTemplateSnapshot>[0] | null
        }>(nhost, GET_WORKOUT_TEMPLATE, { id: workoutTemplateId })

        const template = templateData.workout_templates_by_pk
        if (!template) {
          throw new Error('Modèle de séance introuvable.')
        }
        snapshot = buildProgramTemplateSnapshot(template)
      }
      const object = stripNullishFields(
        {
          program_id: programId,
          week_index: weekIndex,
          day_of_week: dayOfWeek,
          workout_template_id: workoutTemplateId,
          sort_order: sortOrder,
          template_snapshot: snapshot,
          time_local: timeLocal,
        },
        ['time_local'],
      )

      try {
        const data = await graphqlRequest<{
          insert_program_sessions_one: ProgramSession
        }>(nhost, INSERT_PROGRAM_SESSION_ONE, { object })
        return data.insert_program_sessions_one
      } catch (error) {
        if (!isGraphqlMissingFieldError(error, 'time_local')) {
          throw error
        }

        const data = await graphqlRequest<{
          insert_program_sessions_one: ProgramSession
        }>(nhost, INSERT_PROGRAM_SESSION_ONE, { object: omitTimeLocal(object) })
        return data.insert_program_sessions_one
      }
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', variables.programId],
      })
    },
  })
}

export function useUpdateProgramSession() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      sessionId,
      changes,
    }: {
      programId: string
      sessionId: string
      changes: {
        time_local?: string | null
        template_snapshot?: unknown
        workout_template_id?: string
      }
    }) => {
      try {
        const data = await graphqlRequest<{
          update_program_sessions_by_pk: ProgramSession
        }>(nhost, UPDATE_PROGRAM_SESSION, {
          id: sessionId,
          changes,
        })
        return data.update_program_sessions_by_pk
      } catch (error) {
        if (
          changes.time_local === undefined ||
          !isGraphqlMissingFieldError(error, 'time_local')
        ) {
          throw toProgramSessionError(error)
        }

        const rest = omitTimeLocal(changes)
        if (Object.keys(rest).length === 0) {
          return null
        }

        const data = await graphqlRequest<{
          update_program_sessions_by_pk: ProgramSession
        }>(nhost, UPDATE_PROGRAM_SESSION, {
          id: sessionId,
          changes: rest,
        })
        return data.update_program_sessions_by_pk
      }
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', variables.programId],
      })
    },
  })
}

export function useRemoveProgramSession() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      sessionId,
    }: {
      programId: string
      sessionId: string
    }) => {
      try {
        await graphqlRequest(nhost, DELETE_PROGRAM_SESSION, { id: sessionId })
      } catch (error) {
        throw toProgramSessionError(error)
      }
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', variables.programId],
      })
    },
  })
}

export function useActivateCoachProgram() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (programId: string) => {
      const data = await graphqlRequest<{ update_programs_by_pk: Program }>(
        nhost,
        UPDATE_PROGRAM,
        {
          id: programId,
          changes: { status: 'active' },
        },
      )
      return data.update_programs_by_pk
    },
    onSuccess: async (_data, programId) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', programId],
      })
      await queryClient.invalidateQueries({ queryKey: ['coach-programs'] })
    },
  })
}

export async function fetchCoachProgram(
  nhost: Parameters<typeof graphqlRequest>[0],
  programId: string,
) {
  const data = await graphqlRequestWithLineEquipmentFallback<{
    programs_by_pk: Program | null
  }>(nhost, GET_PROGRAM, { id: programId })
  return data.programs_by_pk
}
/** Met à jour l'en-tête d'un programme client (nom, client, durée, date de début). */
export function useUpdateCoachProgram() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      programId: string
      name: string
      athleteId: string | null
      durationWeeks: number
      startDate: string
      /** Ancien programme « jours » : bascule en programme client calendrier. */
      convertFromTemplate?: boolean
    }) => {
      const data = await graphqlRequest<{ update_programs_by_pk: Program }>(
        nhost,
        UPDATE_PROGRAM,
        {
          id: input.programId,
          changes: {
            name: input.name.trim(),
            athlete_id: input.athleteId || null,
            duration_weeks: input.durationWeeks,
            start_date: input.startDate,
            // Le client décide du statut : assigné = actif, sans client = brouillon.
            status: input.athleteId ? 'active' : 'draft',
            ...(input.convertFromTemplate ? { is_template: false } : {}),
          },
        },
      )
      return data.update_programs_by_pk
    },
    onSuccess: async (_data, input) => {
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'programs', input.programId],
      })
      await queryClient.invalidateQueries({ queryKey: ['coach', 'programs'] })
      await queryClient.invalidateQueries({ queryKey: ['coach-programs'] })
    },
  })
}

export type PrescribedWorkoutOutcome = {
  id: string
  title: string
  started_at: string
  program_session_id: string | null
  program_session: { id: string; week_index: number; template_snapshot: unknown } | null
  workout_exercises: DoneWorkoutLine[]
}

/** Séances coach faites + prescription, pour le prévu / fait côté coach. */
export function usePrescribedWorkoutOutcomes(filter: { athleteId?: string; programId?: string }) {
  const { nhost, isAuthenticated } = useAuth()
  const where = filter.programId
    ? { coach_program_id: { _eq: filter.programId } }
    : { user_id: { _eq: filter.athleteId } }

  return useQuery({
    queryKey: ['coach-programs', 'outcomes', filter.programId ?? null, filter.athleteId ?? null],
    enabled: isAuthenticated && Boolean(filter.programId || filter.athleteId),
    staleTime: 60_000,
    // Schéma pas encore migré : la tuile se masque au lieu d'échouer en boucle.
    retry: false,
    queryFn: async () => {
      const data = await graphqlRequest<{ workouts: PrescribedWorkoutOutcome[] }>(
        nhost,
        LIST_PRESCRIBED_WORKOUT_OUTCOMES,
        { where, limit: 20 },
      )
      return data.workouts
    },
  })
}
