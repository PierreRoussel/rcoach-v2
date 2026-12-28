import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  GET_COACH_PRESCRIPTION,
  INSERT_COACH_PRESCRIPTION,
  LIST_COACH_PRESCRIPTIONS_FOR_COACH,
  LIST_MY_ASSIGNED_COACH_PRESCRIPTIONS,
  REPLACE_COACH_PRESCRIPTION_SETS,
  UPDATE_COACH_PRESCRIPTION_EXERCISE,
  UPDATE_COACH_PRESCRIPTION_META,
} from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { graphqlRequestWithPrescriptionLineFallback } from '@/lib/graphql/prescription-line-schema'
import { toPrescriptionSetInputs } from '@/lib/coach/prescription-sets'
import type { PlannedSet } from '@/lib/schedule/planned-loads'
import type { CoachPrescription } from '@/lib/coach/prescription-types'
import {
  buildPrescriptionExercisesFromProgramDay,
  buildPrescriptionExercisesFromWorkoutTemplate,
} from '@/lib/coach/build-prescription-seed'
import type { Program, WorkoutTemplate } from '@/lib/graphql/operations'
import { useAuth } from '@/lib/nhost/AuthProvider'

export function useCoachPrescription(prescriptionId: string | undefined) {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['coach', 'prescription', prescriptionId],
    enabled: isAuthenticated && Boolean(prescriptionId),
    queryFn: async () => {
      const data = await graphqlRequestWithPrescriptionLineFallback<{
        coach_prescriptions_by_pk: CoachPrescription | null
      }>(nhost, GET_COACH_PRESCRIPTION, { id: prescriptionId })

      if (!data.coach_prescriptions_by_pk) {
        throw new Error('Prescription introuvable.')
      }

      return data.coach_prescriptions_by_pk
    },
  })
}

export function useCoachPrescriptionsList() {
  const { nhost, isAuthenticated } = useAuth()

  return useQuery({
    queryKey: ['coach', 'prescriptions'],
    enabled: isAuthenticated,
    queryFn: async () => {
      const data = await graphqlRequestWithPrescriptionLineFallback<{
        coach_prescriptions: Array<{
          id: string
          title: string
          athlete_id: string | null
          updated_at: string
          athlete: { id: string; display_name: string | null } | null
        }>
      }>(nhost, LIST_COACH_PRESCRIPTIONS_FOR_COACH)
      return data.coach_prescriptions
    },
  })
}

export function useAthleteCoachPrescriptions() {
  const { nhost, isAuthenticated, user } = useAuth()
  const athleteId = user?.id

  return useQuery({
    queryKey: ['athlete', 'coach-prescriptions', athleteId],
    enabled: isAuthenticated && Boolean(athleteId),
    queryFn: async () => {
      const data = await graphqlRequestWithPrescriptionLineFallback<{
        coach_prescriptions: Array<{
          id: string
          title: string
          updated_at: string
          coach: { id: string; display_name: string | null } | null
        }>
      }>(nhost, LIST_MY_ASSIGNED_COACH_PRESCRIPTIONS, { athleteId })
      return data.coach_prescriptions
    },
  })
}

export function useCreateCoachPrescription() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      title: string
      athleteId?: string | null
      workoutTemplateId?: string | null
      programDayId?: string | null
      exercises: ReturnType<typeof buildPrescriptionExercisesFromProgramDay>
    }) => {
      const data = await graphqlRequestWithPrescriptionLineFallback<{
        insert_coach_prescriptions_one: { id: string; title: string }
      }>(nhost, INSERT_COACH_PRESCRIPTION, {
        object: {
          title: input.title,
          athlete_id: input.athleteId ?? null,
          workout_template_id: input.workoutTemplateId ?? null,
          program_day_id: input.programDayId ?? null,
          coach_prescription_exercises: {
            data: input.exercises.map((line) => ({
              sort_order: line.sort_order,
              exercise_id: line.exercise_id,
              template_exercise_id: line.template_exercise_id ?? null,
              equipment: line.equipment ?? null,
              tracking_mode: line.tracking_mode ?? null,
              coach_comment: line.coach_comment ?? null,
              illustration_file_id: line.illustration_file_id ?? null,
              illustration_source: line.illustration_source ?? null,
              coach_prescription_sets: {
                data: (line.coach_prescription_sets ?? []).map((set) => ({
                  set_index: set.set_index,
                  weight_kg: set.weight_kg,
                  reps: set.reps,
                  rest_seconds: set.rest_seconds,
                  set_type: set.set_type,
                  target_rpe: set.target_rpe,
                })),
              },
            })),
          },
        },
      })
      return data.insert_coach_prescriptions_one
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'prescriptions'] })
      await queryClient.invalidateQueries({ queryKey: ['athlete', 'coach-prescriptions'] })
    },
  })
}

export function useCreateCoachPrescriptionFromProgramDay() {
  const create = useCreateCoachPrescription()

  return useMutation({
    mutationFn: async (input: {
      program: Program
      programDayId: string
      title: string
      athleteId?: string | null
    }) => {
      const exercises = buildPrescriptionExercisesFromProgramDay(
        input.program,
        input.programDayId,
      )
      return create.mutateAsync({
        title: input.title,
        athleteId: input.athleteId,
        programDayId: input.programDayId,
        exercises,
      })
    },
  })
}

export function useCreateCoachPrescriptionFromTemplate() {
  const create = useCreateCoachPrescription()

  return useMutation({
    mutationFn: async (input: {
      template: WorkoutTemplate
      title: string
      athleteId?: string | null
    }) => {
      const exercises = buildPrescriptionExercisesFromWorkoutTemplate(input.template)
      return create.mutateAsync({
        title: input.title,
        athleteId: input.athleteId,
        workoutTemplateId: input.template.id,
        exercises,
      })
    },
  })
}

export function useUpdateCoachPrescriptionExercise() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: {
      id: string
      coachComment?: string | null
      illustrationFileId?: string | null
      illustrationSource?: string | null
    }) => {
      const data = await graphqlRequest(nhost, UPDATE_COACH_PRESCRIPTION_EXERCISE, {
        id: input.id,
        changes: {
          coach_comment: input.coachComment ?? null,
          illustration_file_id: input.illustrationFileId ?? null,
          illustration_source: input.illustrationSource ?? null,
        },
      })
      return data
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'prescription'] })
      await queryClient.invalidateQueries({
        queryKey: ['coach', 'prescription', variables.id],
      })
    },
  })
}

/** Séries, répétitions, charges et RPE cibles d'un exercice prescrit. */
export function useReplaceCoachPrescriptionSets() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { exerciseLineId: string; sets: PlannedSet[] }) => {
      await graphqlRequest(nhost, REPLACE_COACH_PRESCRIPTION_SETS, {
        exerciseLineId: input.exerciseLineId,
        objects: toPrescriptionSetInputs(input.exerciseLineId, input.sets),
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'prescription'] })
    },
  })
}

export function useUpdateCoachPrescriptionMeta() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { id: string; title: string }) => {
      await graphqlRequest(nhost, UPDATE_COACH_PRESCRIPTION_META, {
        id: input.id,
        changes: { title: input.title },
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['coach', 'prescriptions'] })
      await queryClient.invalidateQueries({ queryKey: ['coach', 'prescription'] })
    },
  })
}