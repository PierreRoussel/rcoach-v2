import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { groupClassApi } from '@/lib/group-class/api'
import { liveApi } from '@/lib/group-class/live/api'
import { GroupClassError } from '@/lib/group-class/errors'
import type {
  Attendance,
  ClassChanges,
  CoachGroupClasses,
  CoachSessionDetail,
  PublishInput,
  SessionChanges,
  SessionScope,
} from '@/lib/group-class/types'
import { useAuth } from '@/lib/nhost/AuthProvider'

const ROOT = ['group-classes', 'coach'] as const

/** Un refus prévu ne change pas au deuxième essai. */
export function retryGroupClass(failureCount: number, error: unknown): boolean {
  return !(error instanceof GroupClassError) && failureCount < 2
}

/** Cours et séances du coach entre deux instants (62 jours au plus). */
export function useCoachGroupClasses(from: Date, to: Date) {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: [...ROOT, 'calendar', from.toISOString(), to.toISOString()],
    enabled: isAuthenticated,
    retry: retryGroupClass,
    staleTime: 30_000,
    queryFn: () => groupClassApi.myClasses(nhost, from.toISOString(), to.toISOString()),
  })
}

/** Accueil et navigation : la fonction peut manquer en base, sans gêner le reste du cockpit. */
export function useCoachGroupClassesToday() {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: [...ROOT, 'overview', start.toISOString()],
    enabled: isAuthenticated,
    retry: retryGroupClass,
    staleTime: 60_000,
    queryFn: async (): Promise<CoachGroupClasses | null> => {
      try {
        return await groupClassApi.myClasses(nhost, start.toISOString(), end.toISOString())
      } catch (error) {
        if (error instanceof GroupClassError) return null
        throw error
      }
    },
  })
}

export function useCoachGroupClass(classId: string) {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: [...ROOT, 'class', classId],
    enabled: isAuthenticated,
    retry: retryGroupClass,
    queryFn: () => groupClassApi.classDetail(nhost, classId),
  })
}

const sessionKey = (sessionId: string) => [...ROOT, 'session', sessionId] as const

export function useCoachSession(sessionId: string, options: { live?: boolean } = {}) {
  const { nhost, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: sessionKey(sessionId),
    enabled: isAuthenticated,
    retry: retryGroupClass,
    // Appel ouvert : les arrivées par QR code apparaissent sans recharger.
    refetchInterval: options.live ? 15_000 : false,
    queryFn: () => groupClassApi.sessionDetail(nhost, sessionId),
  })
}

function useCoachMutation<Input, Output>(
  run: (nhost: ReturnType<typeof useAuth>['nhost'], input: Input) => Promise<Output>,
) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Input) => run(nhost, input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ROOT }),
  })
}

export const usePublishGroupClass = () =>
  useCoachMutation((nhost, input: PublishInput) => groupClassApi.publish(nhost, input))

export const useExtendGroupClass = () =>
  useCoachMutation((nhost, input: { classId: string; dates: string[] }) =>
    groupClassApi.extend(nhost, input.classId, input.dates),
  )

export const useUpdateGroupClass = () =>
  useCoachMutation((nhost, input: { classId: string; changes: ClassChanges }) =>
    groupClassApi.updateClass(nhost, input.classId, input.changes),
  )

export const useRotateGroupClassLink = () =>
  useCoachMutation((nhost, classId: string) => groupClassApi.rotateLink(nhost, classId))

export const useRotateCheckIn = () =>
  useCoachMutation((nhost, sessionId: string) => groupClassApi.rotateCheckIn(nhost, sessionId))

export const useRefreshGroupClassContent = () =>
  useCoachMutation(
    (nhost, input: { classId: string; snapshot: NonNullable<PublishInput['content_snapshot']> }) =>
      groupClassApi.refreshContent(nhost, input.classId, input.snapshot),
  )

export const useUpdateGroupClassSessions = () =>
  useCoachMutation(
    (
      nhost,
      input: { sessionId: string; scope: SessionScope; changes: SessionChanges; cancel?: boolean },
    ) => groupClassApi.updateSessions(nhost, input),
  )

export const useRemoveParticipant = () =>
  useCoachMutation((nhost, bookingId: string) => groupClassApi.removeParticipant(nhost, bookingId))

/** Lève un blocage posé pendant un live. */
export const useUnblockParticipant = () =>
  useCoachMutation((nhost, input: { sessionId: string; bookingId: string }) =>
    liveApi.act(nhost, {
      sessionId: input.sessionId,
      guestToken: null,
      action: 'unblock',
      input: { booking_id: input.bookingId },
    }),
  )

export const useSetGroupClassPayment = () =>
  useCoachMutation((nhost, input: { bookingId: string; paid: boolean }) =>
    groupClassApi.setPayment(nhost, input.bookingId, input.paid),
  )

export function useMarkGroupClassesSeen() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => groupClassApi.markSeen(nhost),
    // Le compteur du menu s'efface, celui de la page reste lisible jusqu'à la prochaine visite.
    onSuccess: () =>
      queryClient.setQueriesData<CoachGroupClasses | null>(
        { queryKey: [...ROOT, 'overview'] },
        (current) => (current ? { ...current, new_bookings: 0 } : current),
      ),
  })
}

/** Appel : le geste s'affiche tout de suite, l'écran garde la trace de ceux qui n'ont pas abouti. */
export function useSetAttendance(sessionId: string) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      bookingIds: string[]
      attendance: Attendance | null
      onlyPending?: boolean
    }) => groupClassApi.setAttendance(nhost, { sessionId, ...input }),
    networkMode: 'always',
    onSuccess: (_result, input) => {
      queryClient.setQueryData<CoachSessionDetail>(sessionKey(sessionId), (current) =>
        current
          ? {
              ...current,
              attendees: current.attendees.map((attendee) =>
                input.bookingIds.includes(attendee.booking_id) &&
                !(input.onlyPending && attendee.attendance)
                  ? {
                      ...attendee,
                      attendance: input.attendance,
                      attendance_source: input.attendance ? 'coach' : null,
                    }
                  : attendee,
              ),
            }
          : current,
      )
      void queryClient.invalidateQueries({ queryKey: [...ROOT, 'class'] })
    },
  })
}

/** Interrupteur du live, consommation du mois et signalements. */
export function useLiveAdmin() {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = ['group-classes', 'admin', 'live']
  const query = useQuery({ queryKey, retry: retryGroupClass, queryFn: () => liveApi.admin(nhost) })
  const update = useMutation({
    mutationFn: (input: { enabled?: boolean; handled_report?: string }) => liveApi.admin(nhost, input),
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
  })
  return { query, update }
}

export function useGroupClassAdminAccess(enabled: boolean) {
  const { nhost } = useAuth()
  const queryClient = useQueryClient()
  const queryKey = ['group-classes', 'admin', 'access']
  const query = useQuery({
    queryKey,
    enabled,
    retry: retryGroupClass,
    queryFn: () => groupClassApi.adminAccess(nhost),
  })
  const update = useMutation({
    mutationFn: (input: { openToAll?: boolean; email?: string; allowed?: boolean }) =>
      groupClassApi.adminAccess(nhost, input),
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
  })
  return { query, update }
}
