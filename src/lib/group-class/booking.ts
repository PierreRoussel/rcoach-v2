import { formatDay, formatTime } from '@/lib/group-class/format'
import type { MyBooking, PublicSession } from '@/lib/group-class/types'

const HOUR = 3_600_000
/** Après cette limite, plus de promotion automatique : premier arrivé, premier servi. */
export const PROMOTION_FREEZE_MS = 2 * HOUR
export const CHECK_IN_OPENS_MS = 30 * 60_000
export const ATTENDANCE_CLOSES_MS = 48 * HOUR
/** « Tu y étais ? » et lecture différée du cardio. */
export const AFTER_CLASS_WINDOW_MS = 7 * 24 * HOUR

export type SessionTiming = Pick<PublicSession, 'starts_at' | 'ends_at'>

export const startOf = (session: SessionTiming) => Date.parse(session.starts_at)
export const endOf = (session: SessionTiming) => Date.parse(session.ends_at)

export function freeSeats(session: Pick<PublicSession, 'capacity' | 'confirmed'>): number {
  return Math.max(0, session.capacity - session.confirmed)
}

export function isPromotionFrozen(session: SessionTiming, now: number): boolean {
  return now >= startOf(session) - PROMOTION_FREEZE_MS
}

/** « mardi 17 h » : fin des promotions automatiques. */
export function promotionLimitLabel(session: SessionTiming & { time_zone: string }): string {
  const iso = new Date(startOf(session) - PROMOTION_FREEZE_MS).toISOString()
  return `${formatDay(iso, session.time_zone).split(' ')[0]} ${formatTime(iso, session.time_zone)}`
}

export function checkInState(session: SessionTiming, now: number): 'early' | 'open' | 'closed' {
  if (now < startOf(session) - CHECK_IN_OPENS_MS) return 'early'
  return now <= endOf(session) + ATTENDANCE_CLOSES_MS ? 'open' : 'closed'
}

/** Live RCoach : la salle d'attente ouvre 15 min avant, et ferme quand le coach termine. */
export const LIVE_OPENS_MS = 15 * 60_000
export function canEnterLive(
  session: SessionTiming & Pick<PublicSession, 'live' | 'live_on' | 'live_ended'>,
  now: number,
): boolean {
  return (
    session.live === true &&
    !session.live_ended &&
    now <= endOf(session) &&
    (session.live_on === true || now >= startOf(session) - LIVE_OPENS_MS)
  )
}

export function isLateCancel(booking: Pick<MyBooking, 'my_status' | 'free_cancel_until'>, now: number) {
  return booking.my_status === 'confirmed' && now > Date.parse(booking.free_cancel_until)
}

/** Réservation qui compte encore pour la personne. */
export function isActiveBooking(booking: Pick<MyBooking, 'my_status' | 'status'>): boolean {
  return (
    booking.status === 'scheduled' &&
    (booking.my_status === 'confirmed' || booking.my_status === 'waitlisted')
  )
}

/** Autre réservation au même moment : on prévient, sans bloquer. */
export function findOverlap(
  bookings: readonly MyBooking[],
  session: SessionTiming & { id: string },
): { booking: MyBooking; minutes: number } | null {
  for (const booking of bookings) {
    if (booking.id === session.id || !isActiveBooking(booking)) continue
    const overlap =
      Math.min(endOf(booking), endOf(session)) - Math.max(startOf(booking), startOf(session))
    if (overlap > 0) return { booking, minutes: Math.round(overlap / 60_000) }
  }
  return null
}

export type HomeCard =
  | { kind: 'question'; booking: MyBooking }
  | { kind: 'merge'; booking: MyBooking }
  | { kind: 'added'; booking: MyBooking }
  | { kind: 'today'; booking: MyBooking }
  | { kind: 'changed'; booking: MyBooking }
  | { kind: 'cancelled'; booking: MyBooking }

function sameLocalDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

/**
 * Cartes « cours » de l'accueil, la plus utile d'abord. Elles ne dépendent pas des séances
 * déjà faites dans la journée : une réservation reste affichée même après un entraînement.
 */
export function homeCards(
  bookings: readonly MyBooking[],
  now: number,
  isAcknowledged: (key: string) => boolean = () => false,
): HomeCard[] {
  const cards: HomeCard[] = []
  const recent = (booking: MyBooking) =>
    endOf(booking) <= now && now <= endOf(booking) + AFTER_CLASS_WINDOW_MS

  for (const booking of bookings) {
    if (isActiveBooking(booking) && endOf(booking) > now && sameLocalDay(startOf(booking), now)) {
      cards.push({ kind: 'today', booking })
    }
  }
  for (const booking of bookings) {
    const upcoming = startOf(booking) > now
    if (
      upcoming &&
      booking.my_status === 'cancelled_by_coach' &&
      !isAcknowledged(cancelledKey(booking))
    ) {
      cards.push({ kind: 'cancelled', booking })
    } else if (
      upcoming &&
      isActiveBooking(booking) &&
      booking.changed_at &&
      !isAcknowledged(changedKey(booking))
    ) {
      cards.push({ kind: 'changed', booking })
    }
  }
  for (const booking of [...bookings].reverse()) {
    if (booking.status !== 'scheduled' || booking.my_status !== 'confirmed' || !recent(booking)) continue
    if (booking.merge_candidate && booking.workout) cards.push({ kind: 'merge', booking })
    else if (booking.attendance === null) cards.push({ kind: 'question', booking })
    else if (booking.attendance === 'present' && booking.workout && !booking.recap_opened) {
      cards.push({ kind: 'added', booking })
    }
  }
  return cards
}

export const changedKey = (booking: Pick<MyBooking, 'id' | 'changed_at'>) =>
  `changed:${booking.id}:${booking.changed_at}`
export const cancelledKey = (booking: Pick<MyBooking, 'id'>) => `cancelled:${booking.id}`

/** Séances terminées dont le cardio peut encore arriver de la montre. */
export function bookingsAwaitingHeartRate(bookings: readonly MyBooking[], now: number): MyBooking[] {
  return bookings.filter(
    (booking) =>
      booking.workout !== null &&
      booking.workout.ended_at !== null &&
      !booking.workout.has_heart_rate &&
      Date.parse(booking.workout.ended_at) <= now &&
      now <= Date.parse(booking.workout.ended_at) + AFTER_CLASS_WINDOW_MS,
  )
}
