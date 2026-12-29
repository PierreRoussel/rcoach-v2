import type { Page } from '@playwright/test'

import type {
  CoachCalendarSession,
  CoachGroupClass,
  CoachGroupClasses,
  CoachSessionDetail,
  GroupClassWorkout,
  MyBooking,
  MyGroupClassBookings,
  OpenGroupClass,
  PublicSession,
} from '../../src/lib/group-class/types'
import { NHOST_GRAPHQL_URL } from './stable'

/**
 * Cours collectifs simulés : le compte de test vit en production, donc aucune fonction SQL
 * n'est appelée. Chaque spec fournit les réponses, les appels reçus sont renvoyés.
 */
type Variables = Record<string, unknown>
export type ClassHandlers = Record<string, (variables: Variables) => unknown>
export type ClassCall = { name: string; variables: Variables }

export async function mockGroupClasses(page: Page, handlers: ClassHandlers): Promise<ClassCall[]> {
  const calls: ClassCall[] = []
  const all: ClassHandlers = {
    get_my_group_class_bookings: () => bookings(),
    get_my_group_classes: () => ({ can_publish: true, new_bookings: 0, classes: [], sessions: [] }) satisfies CoachGroupClasses,
    get_group_class_workout: () => ({ linked: false }) satisfies GroupClassWorkout,
    mark_group_classes_seen: () => ({ ok: true }),
    set_group_class_booking_options: () => ({ ok: true }),
    ...handlers,
  }
  await page.route(NHOST_GRAPHQL_URL, async (route) => {
    const body = route.request().postDataJSON() as { query?: string; variables?: Variables } | null
    const name = body?.query?.match(/^\s*(?:query|mutation) (\w+)/)?.[1] ?? ''
    if (!(name in all)) {
      await route.fallback()
      return
    }
    const variables = body?.variables ?? {}
    calls.push({ name, variables })
    await route.fulfill({ json: { data: { [name]: { value: all[name](variables) } } } })
  })
  return calls
}

export const PARIS = 'Europe/Paris'
export const TOKEN = 'e2eCours01'
export const CLASS_ID = '00000000-0000-4000-8000-00000000c1a5'
const HOUR = 3_600_000
const DAY = 24 * HOUR

export const sessionId = (index: number) => `00000000-0000-4000-8000-0000000005${String(index).padStart(2, '0')}`

/** 19 h à Paris, dans `days` jours. */
export function eveningIn(days: number): Date {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: PARIS }).format(new Date(Date.now() + days * DAY))
  const guess = new Date(`${day}T18:00:00Z`)
  const hour = Number(new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS, hour: '2-digit' }).format(guess).slice(0, 2))
  return new Date(guess.getTime() + (19 - hour) * HOUR)
}

/** Séance qui a commencé il y a `minutes`. */
export const startedAgo = (minutes: number) => new Date(Math.floor(Date.now() / 60_000) * 60_000 - minutes * 60_000)

export function session(index: number, start: Date, overrides: Partial<PublicSession> = {}): PublicSession {
  return {
    id: sessionId(index),
    starts_at: start.toISOString(),
    ends_at: new Date(start.getTime() + HOUR).toISOString(),
    time_zone: PARIS,
    capacity: 20,
    confirmed: 13,
    waitlisted: 0,
    venue: 'Studio Rivage',
    venue_address: '8 rue des Tanneurs, Lyon',
    status: 'scheduled',
    cancel_reason: null,
    online: false,
    my_status: null,
    ...overrides,
  }
}

export function publicClass(sessions: PublicSession[], overrides: Partial<OpenGroupClass> = {}): OpenGroupClass {
  return {
    restricted: false,
    title: 'Cardio chorégraphié',
    description: 'Une heure pour transpirer en musique. Prends une serviette et de l’eau.',
    level: 'all',
    price_label: '12 €',
    payment_direct: false,
    payment_required: false,
    coach_name: 'Léa',
    waitlist_enabled: true,
    cancel_deadline_minutes: 720,
    is_coach: false,
    requested: null,
    sessions,
    ...overrides,
  }
}

export function booking(base: PublicSession, overrides: Partial<MyBooking> = {}): MyBooking {
  return {
    ...base,
    my_status: 'confirmed',
    title: 'Cardio chorégraphié',
    coach_name: 'Léa',
    price_label: '12 €',
    share_token: TOKEN,
    position: null,
    promoted: false,
    late_cancel: false,
    free_cancel_until: new Date(Date.parse(base.starts_at) - 12 * HOUR).toISOString(),
    changed_at: null,
    previous_starts_at: null,
    online_url: null,
    payment_tracked: false,
    payment_required: false,
    payment_status: null,
    payment_url: null,
    payment_note: null,
    content_snapshot: null,
    attendance: null,
    attendance_source: null,
    history_opt_out: false,
    history_dismissed: false,
    recap_opened: false,
    workout: null,
    merge_candidate: null,
    ...overrides,
  }
}

export function bookings(
  mine: MyBooking[] = [],
  available: MyGroupClassBookings['available'] = [],
): MyGroupClassBookings {
  return { reminders_enabled: true, bookings: mine, available }
}

export function coachSession(
  index: number,
  start: Date,
  overrides: Partial<CoachCalendarSession> = {},
): CoachCalendarSession {
  const { online: _online, my_status: _status, ...base } = session(index, start)
  return {
    ...base,
    class_id: CLASS_ID,
    series_id: CLASS_ID,
    title: 'Cardio chorégraphié',
    online_url: null,
    present: 0,
    present_qr: 0,
    absent: 0,
    late_cancels: 0,
    ...overrides,
  }
}

export function coachClasses(sessions: CoachCalendarSession[], newBookings = 0): CoachGroupClasses {
  return {
    can_publish: true,
    new_bookings: newBookings,
    classes: [
      {
        id: CLASS_ID,
        title: 'Cardio chorégraphié',
        share_token: TOKEN,
        archived: false,
        next_starts_at: sessions[0]?.starts_at ?? null,
      },
    ],
    sessions,
  }
}

export function coachClass(sessions: CoachCalendarSession[]): CoachGroupClass {
  return {
    id: CLASS_ID,
    title: 'Cardio chorégraphié',
    description: '',
    level: 'all',
    access: 'link',
    share_token: TOKEN,
    cancel_deadline_minutes: 720,
    waitlist_enabled: true,
    price_label: '12 €',
    payment_url: null,
    payment_note: null,
    payment_required: false,
    workout_template_id: null,
    archived_at: null,
    sessions,
    regulars: [{ name: 'Inès', visits: 4 }],
  }
}

export function sessionDetail(
  base: CoachCalendarSession,
  people: Array<{ name: string; status?: 'confirmed' | 'waitlisted' }>,
): CoachSessionDetail {
  return {
    ...base,
    share_token: TOKEN,
    archived: false,
    payment_tracked: false,
    payment_required: false,
    check_in_token: 'e2ePresence01',
    following: { count: 4, last_starts_at: new Date(Date.parse(base.starts_at) + 21 * DAY).toISOString() },
    attendees: people.map(({ name, status = 'confirmed' }, index) => ({
      booking_id: `00000000-0000-4000-8000-0000000b00${String(index).padStart(2, '0')}`,
      name,
      status,
      booked_at: new Date(Date.now() - DAY).toISOString(),
      queued_at: status === 'waitlisted' ? new Date(Date.now() - DAY).toISOString() : null,
      promoted_at: null,
      cancelled_at: null,
      late_cancel: false,
      attendance: null,
      attendance_source: null,
      payment_status: null,
    })),
  }
}
