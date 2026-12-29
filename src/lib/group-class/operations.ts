/** Fonctions SQL des cours collectifs. Aucune table n'est lisible directement : tout passe par elles. */

const call = (kind: 'query' | 'mutation', name: string, args: Record<string, string>) => {
  const entries = Object.entries(args)
  const variables = entries.map(([key, type]) => `$${key}: ${type}`).join(', ')
  const values = entries.map(([key]) => `${key}: $${key}`).join(', ')
  return {
    name,
    document: /* GraphQL */ `${kind} ${name}${variables ? `(${variables})` : ''} {
  ${name}${values ? `(args: { ${values} })` : ''} { value }
}`,
  }
}

export const GROUP_CLASS_OPERATIONS = {
  // Coach
  publish: call('mutation', 'publish_group_class', { p_input: 'jsonb!' }),
  extend: call('mutation', 'extend_group_class', { p_class_id: 'uuid!', p_dates: 'jsonb!' }),
  updateClass: call('mutation', 'update_group_class', { p_class_id: 'uuid!', p_changes: 'jsonb!' }),
  rotateLink: call('mutation', 'rotate_group_class_link', { p_class_id: 'uuid!' }),
  rotateCheckIn: call('mutation', 'rotate_group_class_check_in', { p_session_id: 'uuid!' }),
  refreshContent: call('mutation', 'refresh_group_class_content', {
    p_class_id: 'uuid!',
    p_snapshot: 'jsonb!',
  }),
  updateSessions: call('mutation', 'update_group_class_sessions', {
    p_session_id: 'uuid!',
    p_scope: 'String!',
    p_changes: 'jsonb!',
    p_cancel: 'Boolean!',
  }),
  removeParticipant: call('mutation', 'remove_group_class_participant', { p_booking_id: 'uuid!' }),
  setAttendance: call('mutation', 'set_group_class_attendance', {
    p_session_id: 'uuid!',
    p_booking_ids: 'jsonb!',
    p_attendance: 'String',
    p_only_pending: 'Boolean!',
  }),
  setPayment: call('mutation', 'set_group_class_payment', { p_booking_id: 'uuid!', p_paid: 'Boolean!' }),
  myClasses: call('mutation', 'get_my_group_classes', { p_from: 'timestamptz!', p_to: 'timestamptz!' }),
  markSeen: call('mutation', 'mark_group_classes_seen', {}),
  classDetail: call('mutation', 'get_group_class', { p_class_id: 'uuid!' }),
  sessionDetail: call('mutation', 'list_group_class_attendees', { p_session_id: 'uuid!' }),
  // Participant
  publicClass: call('query', 'get_public_group_class', { p_token: 'String!', p_session_id: 'uuid' }),
  book: call('mutation', 'book_group_class', {
    p_token: 'String!',
    p_session_ids: 'jsonb!',
    p_history_opt_out: 'Boolean!',
  }),
  cancelBooking: call('mutation', 'cancel_group_class_booking', { p_session_id: 'uuid!' }),
  setOptions: call('mutation', 'set_group_class_booking_options', {
    p_session_id: 'uuid!',
    p_options: 'jsonb!',
  }),
  declarePayment: call('mutation', 'declare_group_class_payment', {
    p_session_id: 'uuid!',
    p_declared: 'Boolean!',
  }),
  setReminders: call('mutation', 'set_group_class_reminders', { p_enabled: 'Boolean!' }),
  myBookings: call('mutation', 'get_my_group_class_bookings', {}),
  confirmAttendance: call('mutation', 'confirm_my_attendance', {
    p_session_id: 'uuid!',
    p_present: 'Boolean!',
  }),
  checkIn: call('mutation', 'check_in_with_qr', { p_token: 'String!' }),
  mergeWorkout: call('mutation', 'merge_group_class_workout', {
    p_session_id: 'uuid!',
    p_workout_id: 'uuid!',
    p_merge: 'Boolean!',
  }),
  detachWorkout: call('mutation', 'detach_group_class_workout', { p_workout_id: 'uuid!' }),
  workoutContext: call('mutation', 'get_group_class_workout', { p_workout_id: 'uuid!' }),
  exportData: call('mutation', 'export_my_group_class_data', {}),
  // Live, avec ou sans compte
  live: call('mutation', 'group_class_live', {
    p_session_id: 'uuid!',
    p_guest_token: 'String',
    p_connection_id: 'uuid',
    p_report: 'jsonb',
  }),
  liveAct: call('mutation', 'group_class_live_act', {
    p_session_id: 'uuid!',
    p_action: 'String!',
    p_input: 'jsonb',
    p_guest_token: 'String',
  }),
  claimGuest: call('mutation', 'claim_group_class_guest', { p_guest_token: 'String!' }),
  // Admin
  liveAdmin: call('mutation', 'admin_group_class_live', { p_input: 'jsonb' }),
  adminAccess: call('mutation', 'admin_group_class_access', {
    p_open_to_all: 'Boolean',
    p_email: 'String',
    p_allowed: 'Boolean!',
  }),
} as const

export const SAVE_WORKOUT_FEEDBACK = /* GraphQL */ `
  mutation SaveWorkoutFeedback($workoutId: uuid!, $perceivedEffort: Int!) {
    insert_workout_feedback_one(
      object: { workout_id: $workoutId, perceived_effort: $perceivedEffort }
      on_conflict: { constraint: workout_feedback_pkey, update_columns: [perceived_effort] }
    ) {
      workout_id
    }
  }
`

export const UPDATE_WORKOUT_TIMES = /* GraphQL */ `
  mutation UpdateWorkoutTimes($id: uuid!, $startedAt: timestamptz!, $endedAt: timestamptz!) {
    update_workouts_by_pk(pk_columns: { id: $id }, _set: { started_at: $startedAt, ended_at: $endedAt }) {
      id
    }
  }
`
