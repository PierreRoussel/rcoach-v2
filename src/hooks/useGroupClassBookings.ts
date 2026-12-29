import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { retryGroupClass } from '@/hooks/useCoachGroupClasses'
import { groupClassApi } from '@/lib/group-class/api'
import { GroupClassError } from '@/lib/group-class/errors'
import type { GroupClassWorkout, MyGroupClassBookings } from '@/lib/group-class/types'
import { useAuth } from '@/lib/nhost/AuthProvider'

const MY_BOOKINGS = ['group-classes', 'mine'] as const
const EMPTY: MyGroupClassBookings = { reminders_enabled: true, bookings: [], available: [] }

/** Mes réservations. Sert l'accueil et le planning : un refus du serveur donne une liste vide. */
export function useMyGroupClassBookings() {
  const { nhost, isAuthenticated, user } = useAuth()
  return useQuery({
    queryKey: [...MY_BOOKINGS, user?.id],
    enabled: isAuthenticated && Boolean(user?.id),
    retry: retryGroupClass,
    staleTime: 60_000,
    queryFn: async () => {
      try {
        return await groupClassApi.myBookings(nhost)
      } catch (error) {
        if (error instanceof GroupClassError) return EMPTY
        throw error
      }
    },
  })
}

/** Page publique d'un cours, avec ou sans compte. */
export function usePublicGroupClass(token: string, sessionId: string | null) {
  const { nhost, isLoading, user } = useAuth()
  return useQuery({
    // L'identité change la réponse : cours réservé aux clients, ma réservation, mon propre cours.
    queryKey: ['group-classes', 'public', token, sessionId, user?.id ?? null],
    enabled: !isLoading && token !== '',
    retry: retryGroupClass,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    queryFn: () => groupClassApi.publicClass(nhost, token, sessionId),
  })
}

function useBookingMutation<Input, Output>(
  run: (nhost: ReturnType<typeof useAuth>['nhost'], input: Input) => Promise<Output>,
  options: { touchesHistory?: boolean } = {},
) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Input) => run(nhost, input),
    onSettled: async () => {
      if (options.touchesHistory) void queryClient.invalidateQueries({ queryKey: ['workouts'] })
      await queryClient.invalidateQueries({ queryKey: ['group-classes'] })
    },
  })
}

export const useBookGroupClass = () =>
  useBookingMutation(
    (nhost, input: { token: string; sessionIds: string[]; historyOptOut: boolean }) =>
      groupClassApi.book(nhost, input),
  )

export const useCancelGroupClassBooking = () =>
  useBookingMutation((nhost, sessionId: string) => groupClassApi.cancelBooking(nhost, sessionId))

export const useSetBookingOptions = () =>
  useBookingMutation(
    (nhost, input: { sessionId: string; history_opt_out?: boolean; recap_opened?: boolean }) => {
      const { sessionId, ...options } = input
      return groupClassApi.setOptions(nhost, sessionId, options)
    },
  )

export const useDeclareGroupClassPayment = () =>
  useBookingMutation((nhost, input: { sessionId: string; declared: boolean }) =>
    groupClassApi.declarePayment(nhost, input.sessionId, input.declared),
  )

export const useSetGroupClassReminders = () =>
  useBookingMutation((nhost, enabled: boolean) => groupClassApi.setReminders(nhost, enabled))

export const useConfirmMyAttendance = () =>
  useBookingMutation(
    (nhost, input: { sessionId: string; present: boolean }) =>
      groupClassApi.confirmAttendance(nhost, input.sessionId, input.present),
    { touchesHistory: true },
  )

export const useCheckInWithQr = () =>
  useBookingMutation((nhost, token: string) => groupClassApi.checkIn(nhost, token))

export const useMergeGroupClassWorkout = () =>
  useBookingMutation(
    (nhost, input: { sessionId: string; workoutId: string; merge: boolean }) =>
      groupClassApi.mergeWorkout(nhost, input),
    { touchesHistory: true },
  )

export const useDetachGroupClassWorkout = () =>
  useBookingMutation((nhost, workoutId: string) => groupClassApi.detachWorkout(nhost, workoutId), {
    touchesHistory: true,
  })

export const useSaveWorkoutFeedback = () =>
  useBookingMutation((nhost, input: { workoutId: string; perceivedEffort: number }) =>
    groupClassApi.saveFeedback(nhost, input.workoutId, input.perceivedEffort),
  )

/** Cours auquel une séance de mon historique est rattachée, et mes venues précédentes. */
export function useGroupClassWorkout(workoutId: string, enabled = true) {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: ['group-classes', 'workout', workoutId],
    enabled: enabled && isAuthenticated && Boolean(workoutId),
    retry: retryGroupClass,
    queryFn: async (): Promise<GroupClassWorkout> => {
      try {
        return await groupClassApi.workoutContext(nhost, workoutId)
      } catch (error) {
        if (error instanceof GroupClassError) return { linked: false }
        throw error
      }
    },
  })
}
