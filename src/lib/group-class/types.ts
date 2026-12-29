import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

/** Vocabulaire : un cours (fiche) a des séances (dates) ; une réservation lie une personne à une séance. */

export type GroupClassLevel = 'all' | 'beginner' | 'advanced'
export type GroupClassAccess = 'link' | 'clients'

export type BookingStatus =
  | 'confirmed'
  | 'waitlisted'
  | 'cancelled_by_user'
  | 'cancelled_by_coach'
  | 'removed_by_coach'
  | 'expired'

export type Attendance = 'present' | 'absent'

/** `ok`, ou pourquoi le coach ne peut pas ouvrir de live. */
export type LiveRight = 'ok' | 'not_ready' | 'closed' | 'subscription_required'

/** Rien : à payer. « declared » : la personne dit avoir payé, le coach doit vérifier. */
export type PaymentStatus = 'declared' | 'paid'

type SessionBase = {
  id: string
  starts_at: string
  ends_at: string
  time_zone: string
  capacity: number
  confirmed: number
  waitlisted: number
  venue: string
  venue_address: string
  status: 'scheduled' | 'cancelled'
  cancel_reason: string | null
}

/** Séance vue par un participant ou un visiteur : ni inscrits, ni lien de visio. */
export type PublicSession = SessionBase & {
  online: boolean
  /** Cours en direct dans RCoach. Absent avant la mise à jour de la base. */
  live?: boolean
  /** Le coach a démarré le cours. */
  live_on?: boolean
  live_ended?: boolean
  my_status: BookingStatus | null
}

export type OpenGroupClass = {
  restricted: false
  title: string
  description: string
  level: GroupClassLevel | null
  price_label: string | null
  /** Le coach a donné un moyen de payer, visible des seuls inscrits confirmés. */
  payment_direct: boolean
  payment_required: boolean
  coach_name: string
  waitlist_enabled: boolean
  /** On peut entrer dans un live sans compte. */
  guest_allowed?: boolean
  cancel_deadline_minutes: number
  is_coach: boolean
  /** La date du lien, même passée ou annulée. */
  requested: PublicSession | null
  sessions: PublicSession[]
}

export type PublicGroupClass = { restricted: true; title: string; coach_name: string } | OpenGroupClass

export type BookingResult = {
  session_id: string
  status: 'confirmed' | 'waitlisted' | 'full' | 'removed' | 'session_cancelled' | 'session_started'
  position: number | null
}

export type MyBooking = PublicSession & {
  my_status: BookingStatus
  title: string
  /** Vide si le compte du coach est supprimé. */
  coach_name: string
  price_label: string | null
  share_token: string | null
  position: number | null
  promoted: boolean
  late_cancel: boolean
  free_cancel_until: string
  changed_at: string | null
  previous_starts_at: string | null
  /** Vide aussi tant que le paiement demandé n'est pas validé par le coach. */
  online_url: string | null
  payment_tracked: boolean
  payment_required: boolean
  payment_status: PaymentStatus | null
  payment_url: string | null
  payment_note: string | null
  content_snapshot: ProgramTemplateSnapshot | null
  attendance: Attendance | null
  attendance_source: 'coach' | 'participant' | 'qr' | 'live' | null
  live_seconds?: number | null
  history_opt_out: boolean
  history_dismissed: boolean
  recap_opened: boolean
  workout: {
    id: string
    auto: boolean
    started_at: string
    ended_at: string | null
    has_heart_rate: boolean
  } | null
  merge_candidate: { id: string; title: string; started_at: string } | null
}

export type AvailableSession = PublicSession & {
  title: string
  coach_name: string
  share_token: string
}

export type MyGroupClassBookings = {
  reminders_enabled: boolean
  bookings: MyBooking[]
  /** Séances ouvertes de mes coachs, pas encore réservées. */
  available: AvailableSession[]
}

export type CoachSession = SessionBase & {
  class_id: string
  series_id: string
  online_url: string | null
  live?: boolean
  live_started_at?: string | null
  live_ended_at?: string | null
  present: number
  present_qr: number
  absent: number
  late_cancels: number
}

export type CoachCalendarSession = CoachSession & { title: string }

export type CoachGroupClasses = {
  can_publish: boolean
  live_right?: LiveRight
  new_bookings: number
  classes: Array<{
    id: string
    title: string
    share_token: string
    archived: boolean
    next_starts_at: string | null
  }>
  sessions: CoachCalendarSession[]
}

export type CoachGroupClass = {
  id: string
  title: string
  description: string
  level: GroupClassLevel | null
  access: GroupClassAccess
  guest_allowed?: boolean
  share_token: string
  cancel_deadline_minutes: number
  waitlist_enabled: boolean
  price_label: string | null
  payment_url: string | null
  payment_note: string | null
  payment_required: boolean
  workout_template_id: string | null
  archived_at: string | null
  sessions: CoachSession[]
  regulars: Array<{ name: string; visits: number }>
}

export type Attendee = {
  booking_id: string
  name: string
  status: BookingStatus
  booked_at: string
  queued_at: string | null
  promoted_at: string | null
  cancelled_at: string | null
  late_cancel: boolean
  attendance: Attendance | null
  attendance_source: 'coach' | 'participant' | 'qr' | 'live' | null
  payment_status: PaymentStatus | null
  /** Sans compte RCoach. */
  guest?: boolean
  live_seconds?: number | null
  blocked?: boolean
}

export type CoachSessionDetail = CoachCalendarSession & {
  share_token: string
  archived: boolean
  payment_tracked: boolean
  payment_required: boolean
  check_in_token: string
  live_right?: LiveRight
  following: { count: number; last_starts_at: string | null }
  attendees: Attendee[]
}

export type PublishInput = {
  title: string
  description: string
  level: GroupClassLevel | null
  access: GroupClassAccess
  /** « 2027-01-12 », à l'heure du lieu. */
  dates: string[]
  local_time: string
  duration_minutes: number
  time_zone: string
  capacity: number
  venue: string
  venue_address: string
  online_url: string | null
  live: boolean
  guest_allowed: boolean
  workout_template_id: string | null
  content_snapshot: ProgramTemplateSnapshot | null
  cancel_deadline_minutes: number
  waitlist_enabled: boolean
  price_label: string | null
  payment_url: string | null
  payment_note: string | null
  payment_required: boolean
}

export type ClassChanges = Partial<
  Pick<
    PublishInput,
    | 'title'
    | 'description'
    | 'level'
    | 'access'
    | 'cancel_deadline_minutes'
    | 'waitlist_enabled'
    | 'price_label'
    | 'payment_url'
    | 'payment_note'
    | 'payment_required'
    | 'guest_allowed'
  >
> & { archived?: boolean }

export type SessionScope = 'one' | 'following'

export type SessionChanges = Partial<
  Pick<
    PublishInput,
    'local_time' | 'duration_minutes' | 'venue' | 'venue_address' | 'online_url' | 'live' | 'capacity'
  >
> & { date?: string; reason?: string }

export type BlockedSession = {
  session_id: string
  starts_at: string
  time_zone: string
  confirmed: number
}

export type PreviousVisit = {
  workout_id: string
  started_at: string
  avg_bpm: number | null
  max_bpm: number | null
  per_minute: number[] | null
  reference_max_bpm: number | null
  perceived_effort: number | null
}

/** Ce qui relie une séance de l'historique à son cours. */
export type GroupClassWorkout =
  | { linked: false }
  | {
      linked: true
      session_id: string
      auto: boolean
      title: string
      coach_name: string | null
      starts_at: string
      ends_at: string
      time_zone: string
      content_snapshot: ProgramTemplateSnapshot | null
      perceived_effort: number | null
      visit_count: number
      previous: PreviousVisit[]
      last_visit_at: string | null
      next: (PublicSession & { share_token: string }) | null
    }

export type CheckInResult = {
  session_id: string
  title: string
  coach_name: string
  starts_at: string
  ends_at: string
  time_zone: string
  venue: string
}

export type GroupClassAccessSettings = {
  open_to_all: boolean
  pilots: Array<{ email: string; name: string }>
}
