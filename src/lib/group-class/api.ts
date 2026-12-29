import type { NhostClient } from '@nhost/nhost-js'

import { graphqlRequest } from '@/lib/graphql/request'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { GroupClassError } from '@/lib/group-class/errors'
import { GROUP_CLASS_OPERATIONS, SAVE_WORKOUT_FEEDBACK } from '@/lib/group-class/operations'
import type {
  Attendance,
  BlockedSession,
  BookingResult,
  CheckInResult,
  ClassChanges,
  CoachGroupClass,
  CoachGroupClasses,
  CoachSessionDetail,
  GroupClassAccessSettings,
  GroupClassWorkout,
  MyGroupClassBookings,
  PublicGroupClass,
  PublishInput,
  SessionChanges,
  SessionScope,
} from '@/lib/group-class/types'

type OperationName = keyof typeof GROUP_CLASS_OPERATIONS
type JsonbRow = { value: unknown }

export async function callGroupClass<T>(
  nhost: NhostClient,
  operation: OperationName,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const { name, document } = GROUP_CLASS_OPERATIONS[operation]
  let data: Record<string, JsonbRow | JsonbRow[] | null>
  try {
    data = await graphqlRequest(nhost, document, variables)
  } catch (error) {
    // App en avance sur la base : le déploiement web précède parfois la migration.
    if (isGraphqlMissingFieldError(error, name)) throw new GroupClassError('not_deployed')
    throw error
  }
  const row = data[name]
  const value = (Array.isArray(row) ? row[0] : row)?.value
  if (!value || typeof value !== 'object') throw new GroupClassError('not_found')
  if ('error' in value && typeof value.error === 'string') {
    throw new GroupClassError(
      value.error,
      'sessions' in value ? (value.sessions as BlockedSession[]) : [],
    )
  }
  return value as T
}

const call = callGroupClass

export const groupClassApi = {
  publish: (nhost: NhostClient, input: PublishInput) =>
    call<{ class_id: string; share_token: string }>(nhost, 'publish', { p_input: input }),
  extend: (nhost: NhostClient, classId: string, dates: string[]) =>
    call<{ added: number }>(nhost, 'extend', { p_class_id: classId, p_dates: dates }),
  updateClass: (nhost: NhostClient, classId: string, changes: ClassChanges) =>
    call<{ share_token: string }>(nhost, 'updateClass', { p_class_id: classId, p_changes: changes }),
  rotateLink: (nhost: NhostClient, classId: string) =>
    call<{ share_token: string }>(nhost, 'rotateLink', { p_class_id: classId }),
  rotateCheckIn: (nhost: NhostClient, sessionId: string) =>
    call<{ check_in_token: string }>(nhost, 'rotateCheckIn', { p_session_id: sessionId }),
  refreshContent: (nhost: NhostClient, classId: string, snapshot: PublishInput['content_snapshot']) =>
    call<{ updated: number }>(nhost, 'refreshContent', { p_class_id: classId, p_snapshot: snapshot }),
  updateSessions: (
    nhost: NhostClient,
    input: { sessionId: string; scope: SessionScope; changes: SessionChanges; cancel?: boolean },
  ) =>
    call<{ sessions: number; people: number; promoted?: number }>(nhost, 'updateSessions', {
      p_session_id: input.sessionId,
      p_scope: input.scope,
      p_changes: input.changes,
      p_cancel: input.cancel ?? false,
    }),
  removeParticipant: (nhost: NhostClient, bookingId: string) =>
    call<{ ok: true }>(nhost, 'removeParticipant', { p_booking_id: bookingId }),
  setAttendance: (
    nhost: NhostClient,
    input: {
      sessionId: string
      bookingIds: string[]
      attendance: Attendance | null
      onlyPending?: boolean
    },
  ) =>
    call<{ ok: true }>(nhost, 'setAttendance', {
      p_session_id: input.sessionId,
      p_booking_ids: input.bookingIds,
      p_attendance: input.attendance,
      p_only_pending: input.onlyPending ?? false,
    }),
  setPayment: (nhost: NhostClient, bookingId: string, paid: boolean) =>
    call<{ ok: true }>(nhost, 'setPayment', { p_booking_id: bookingId, p_paid: paid }),
  myClasses: (nhost: NhostClient, from: string, to: string) =>
    call<CoachGroupClasses>(nhost, 'myClasses', { p_from: from, p_to: to }),
  markSeen: (nhost: NhostClient) => call<{ ok: true }>(nhost, 'markSeen'),
  classDetail: (nhost: NhostClient, classId: string) =>
    call<CoachGroupClass>(nhost, 'classDetail', { p_class_id: classId }),
  sessionDetail: (nhost: NhostClient, sessionId: string) =>
    call<CoachSessionDetail>(nhost, 'sessionDetail', { p_session_id: sessionId }),

  publicClass: (nhost: NhostClient, token: string, sessionId: string | null) =>
    call<PublicGroupClass>(nhost, 'publicClass', { p_token: token, p_session_id: sessionId }),
  book: (
    nhost: NhostClient,
    input: { token: string; sessionIds: string[]; historyOptOut: boolean },
  ) =>
    call<{ results: BookingResult[] }>(nhost, 'book', {
      p_token: input.token,
      p_session_ids: input.sessionIds,
      p_history_opt_out: input.historyOptOut,
    }),
  cancelBooking: (nhost: NhostClient, sessionId: string) =>
    call<{ late: boolean }>(nhost, 'cancelBooking', { p_session_id: sessionId }),
  setOptions: (
    nhost: NhostClient,
    sessionId: string,
    options: { history_opt_out?: boolean; recap_opened?: boolean },
  ) => call<{ ok: true }>(nhost, 'setOptions', { p_session_id: sessionId, p_options: options }),
  declarePayment: (nhost: NhostClient, sessionId: string, declared: boolean) =>
    call<{ ok: true }>(nhost, 'declarePayment', { p_session_id: sessionId, p_declared: declared }),
  setReminders: (nhost: NhostClient, enabled: boolean) =>
    call<{ ok: true }>(nhost, 'setReminders', { p_enabled: enabled }),
  myBookings: (nhost: NhostClient) => call<MyGroupClassBookings>(nhost, 'myBookings'),
  confirmAttendance: (nhost: NhostClient, sessionId: string, present: boolean) =>
    call<{ ok: true }>(nhost, 'confirmAttendance', { p_session_id: sessionId, p_present: present }),
  checkIn: (nhost: NhostClient, token: string) =>
    call<CheckInResult>(nhost, 'checkIn', { p_token: token }),
  mergeWorkout: (
    nhost: NhostClient,
    input: { sessionId: string; workoutId: string; merge: boolean },
  ) =>
    call<{ workout_id?: string }>(nhost, 'mergeWorkout', {
      p_session_id: input.sessionId,
      p_workout_id: input.workoutId,
      p_merge: input.merge,
    }),
  detachWorkout: (nhost: NhostClient, workoutId: string) =>
    call<{ ok: true }>(nhost, 'detachWorkout', { p_workout_id: workoutId }),
  workoutContext: (nhost: NhostClient, workoutId: string) =>
    call<GroupClassWorkout>(nhost, 'workoutContext', { p_workout_id: workoutId }),
  exportData: (nhost: NhostClient) =>
    call<{ bookings: unknown[]; feedback: unknown[]; classes: unknown[] }>(nhost, 'exportData'),
  saveFeedback: (nhost: NhostClient, workoutId: string, perceivedEffort: number) =>
    graphqlRequest<unknown>(nhost, SAVE_WORKOUT_FEEDBACK, { workoutId, perceivedEffort }),

  adminAccess: (
    nhost: NhostClient,
    input: { openToAll?: boolean; email?: string; allowed?: boolean } = {},
  ) =>
    call<GroupClassAccessSettings>(nhost, 'adminAccess', {
      p_open_to_all: input.openToAll ?? null,
      p_email: input.email ?? null,
      p_allowed: input.allowed ?? true,
    }),
}
