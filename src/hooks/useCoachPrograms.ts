import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { buildProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import type { ProgramSessionSlotInput } from '@/lib/coach/program-builder'
import {
  DELETE_PROGRAM_SESSION,
  GET_PROGRAM,
  GET_WORKOUT_TEMPLATE,
  INSERT_PROGRAM,
  INSERT_PROGRAM_SESSION_ONE,
  INSERT_PROGRAM_SESSIONS,
  LIST_ASSIGNED_COACH_PROGRAMS,
  LIST_PROGRAM_WORKOUTS,
  UPDATE_PROGRAM,
  type Program,
  type ProgramSession,
} from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { graphqlRequest } from '@/lib/graphql/request'
import { useAuth } from '@/lib/nhost/AuthProvider'

export function useAssignedCoachPrograms() {
  const { nhost, isAuthenticated, user } = useAuth()

  return useQuery({
    queryKey: ['coach-programs', 'assigned', user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    queryFn: async () => {
      const data = await graphqlRequestWithLineEquipmentFallback<{
        programs: Program[]
      }>(nhost, LIST_ASSIGNED_COACH_PROGRAMS)
      return data.programs
    },
  })
}

export function useProgramWorkouts(programId: string) {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['coach-programs', programId, 'workouts'],
    enabled: isAuthenticated && Boolean(programId),
    queryFn: async () => {
      const data = await graphqlRequest<{
        workouts: Array<{
          id: string
          program_session_id: string | null
          started_at: string
          workout_exercises: Array<{
            exercise: { muscle_group: string | null }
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
      athleteId: string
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
        await graphqlRequest(nhost, INSERT_PROGRAM_SESSIONS, {
          objects: input.sessions.map((session) => ({
            program_id: program.id,
            week_index: session.weekIndex,
            day_of_week: session.dayOfWeek,
            workout_template_id: session.workoutTemplateId,
            sort_order: session.sortOrder ?? 0,
            template_snapshot: session.templateSnapshot,
          })),
        })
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
    }: {
      programId: string
      weekIndex: number
      dayOfWeek: number
      workoutTemplateId: string
      sortOrder?: number
    }) => {
      const templateData = await graphqlRequestWithLineEquipmentFallback<{
        workout_templates_by_pk: Parameters<typeof buildProgramTemplateSnapshot>[0] | null
      }>(nhost, GET_WORKOUT_TEMPLATE, { id: workoutTemplateId })

      const template = templateData.workout_templates_by_pk
      if (!template) {
        throw new Error('Modèle de séance introuvable.')
      }

      const snapshot = buildProgramTemplateSnapshot(template)

      const data = await graphqlRequest<{
        insert_program_sessions_one: ProgramSession
      }>(nhost, INSERT_PROGRAM_SESSION_ONE, {
        object: {
          program_id: programId,
          week_index: weekIndex,
          day_of_week: dayOfWeek,
          workout_template_id: workoutTemplateId,
          sort_order: sortOrder,
          template_snapshot: snapshot,
        },
      })

      return data.insert_program_sessions_one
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
      programId: _programId,
      sessionId,
    }: {
      programId: string
      sessionId: string
    }) => {
      await graphqlRequest(nhost, DELETE_PROGRAM_SESSION, { id: sessionId })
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