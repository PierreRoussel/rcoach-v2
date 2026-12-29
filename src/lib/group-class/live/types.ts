import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import type { Attendance, BookingStatus, PaymentStatus } from '@/lib/group-class/types'

/** Ce que la personne peut faire maintenant. La base décide, l'écran suit. */
export type LiveGate =
  | 'open'
  | 'too_early'
  | 'ended'
  | 'cancelled'
  | 'external'
  | 'none'
  | 'waitlisted'
  | 'removed'
  | 'payment'
  | 'pending'
  | 'refused'

export type LiveRole = 'coach' | 'participant' | 'guest'
export type LiveConnection = 'ok' | 'replaced' | 'removed' | 'ended' | 'left' | 'missing'

export type LiveStepState = {
  index: number
  at: string
  paused_at?: string | null
}

export type LivePerson = {
  booking_id: string
  name: string
  guest: boolean
  payment_status: PaymentStatus | null
  attendance: Attendance | null
  attendance_source: string | null
  seconds: number | null
  mic_open: boolean
  camera_blocked: boolean
  /** Vide si la personne n'est pas connectée. */
  connection_id: string | null
  camera: string | null
  mic: string | null
  hand_at: string | null
}

export type LiveRequest = { guest_id: string; name: string; asked_at: string }

export type LiveMe = {
  name: string
  rules_accepted: boolean
  mic_open: boolean
  camera_blocked: boolean
  hand: boolean
  seconds: number | null
  attendance: Attendance | null
  booking_status: BookingStatus | null
  price_label: string | null
  payment_tracked: boolean
  payment_required: boolean
  payment_status: PaymentStatus | null
  payment_url: string | null
  payment_note: string | null
}

export type LiveState = {
  gate: LiveGate
  role: LiveRole | null
  connection: LiveConnection | null
  server_now: string
  session: {
    id: string
    title: string
    coach_name: string
    starts_at: string
    ends_at: string
    time_zone: string
    capacity: number
    status: 'scheduled' | 'cancelled'
    cancel_reason: string | null
    live: boolean
  }
  started_at: string | null
  ended_at: string | null
  step: LiveStepState | null
  share_token: string | null
  guest_entry: boolean
  /** Absent des lectures faites pendant le cours : il ne change plus. */
  program?: ProgramTemplateSnapshot | null
  online_url?: string | null
  // Coach
  arrivals_open?: boolean
  payment_tracked?: boolean
  requests?: LiveRequest[]
  people?: LivePerson[]
  // Participant
  me?: LiveMe
  coach?: { connection_id: string; camera: string | null; mic: string | null } | null
}

export type MediaKind = 'camera' | 'mic'
export type Quality = 'h' | 'l'

/** Commandes d'un live. La base vérifie qui a le droit de quoi. */
export type LiveAction =
  | { action: 'hand'; input: { up: boolean } }
  | { action: 'leave'; input: { connection_id: string } }
  | { action: 'declare_payment'; input: { declared: boolean } }
  | { action: 'block_coach'; input?: undefined }
  | { action: 'report'; input: { reason: ReportReason; details: string; booking_id?: string } }
  | { action: 'start' | 'end'; input?: undefined }
  | { action: 'step'; input: { index: number } }
  | { action: 'pause'; input: { paused: boolean } }
  | { action: 'arrivals'; input: { open: boolean } }
  | { action: 'admit' | 'refuse'; input: { guest_id: string } }
  | { action: 'mic'; input: { booking_id: string; open: boolean } }
  | { action: 'camera'; input: { booking_id: string; blocked: boolean } }
  | { action: 'lower_hand' | 'unblock'; input: { booking_id: string } }
  | { action: 'remove'; input: { booking_id: string; block: boolean } }
  | { action: 'fallback'; input: { url: string } }

export type ReportReason = 'behaviour' | 'image' | 'fraud' | 'other'

export type LiveAdmin = {
  ready: boolean
  enabled: boolean
  month_gb: number
  limit_gb: number
  reports: Array<{
    id: string
    reason: ReportReason
    details: string
    created_at: string
    target_role: 'coach' | 'participant'
    class_title: string | null
    starts_at: string | null
    time_zone: string | null
    coach_name: string | null
    coach_email: string | null
    reporter: string | null
    target: string | null
  }>
}
