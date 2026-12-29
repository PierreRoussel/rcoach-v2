import { durationMinutes, localDateKey, localTimeKey } from '@/lib/group-class/format'
import { LIVE_CAPACITY_ERROR, LIVE_MAX_CAPACITY, onlineUrlError } from '@/lib/group-class/class-form'
import type { CoachSessionDetail, SessionChanges } from '@/lib/group-class/types'

export type SessionEditValues = {
  date: string
  time: string
  duration: number
  venue: string
  address: string
  onlineUrl: string
  live: boolean
  capacity: number
}

export type SessionEditErrors = Partial<Record<keyof SessionEditValues, string>>

export function sessionEditValues(session: CoachSessionDetail): SessionEditValues {
  return {
    date: localDateKey(session.starts_at, session.time_zone),
    time: localTimeKey(session.starts_at, session.time_zone),
    duration: durationMinutes(session.starts_at, session.ends_at),
    venue: session.venue,
    address: session.venue_address,
    // L'adresse d'un live est fixée par la base : elle ne se saisit pas.
    onlineUrl: session.live ? '' : (session.online_url ?? ''),
    live: session.live ?? false,
    capacity: session.capacity,
  }
}

export function validateSessionEdit(values: SessionEditValues, online: boolean): SessionEditErrors {
  const errors: SessionEditErrors = {}
  if (!values.date) errors.date = 'Choisissez une date.'
  if (!values.time) errors.time = 'Choisissez une heure.'
  if (values.capacity < 1) errors.capacity = 'De 1 à 200 places.'
  if (online && values.live) {
    if (values.capacity > LIVE_MAX_CAPACITY) errors.capacity = LIVE_CAPACITY_ERROR
  } else if (online) {
    const error = onlineUrlError(values.onlineUrl)
    if (error) errors.onlineUrl = error
  } else if (!values.venue.trim()) errors.venue = 'Indiquez où se passe le cours.'
  return errors
}

/** Seulement les champs modifiés : « et les suivantes » ne doit pas écraser le reste. */
export function sessionChanges(session: CoachSessionDetail, values: SessionEditValues): SessionChanges {
  const before = sessionEditValues(session)
  const changes: SessionChanges = {}
  if (values.date !== before.date) changes.date = values.date
  if (values.time !== before.time) changes.local_time = values.time
  if (values.duration !== before.duration) changes.duration_minutes = values.duration
  if (values.venue.trim() !== before.venue) changes.venue = values.venue.trim()
  if (values.address.trim() !== before.address) changes.venue_address = values.address.trim()
  if (values.live !== before.live) changes.live = values.live
  if (!values.live && values.onlineUrl.trim() !== before.onlineUrl) changes.online_url = values.onlineUrl.trim() || null
  if (values.capacity !== before.capacity) changes.capacity = values.capacity
  return changes
}

/** Un changement d'horaire ou de lieu écrit aux inscrits ; un nombre de places ou un lien de visio, non. */
export function notifiesPeople(changes: SessionChanges): boolean {
  return Object.keys(changes).some((key) => !['capacity', 'online_url', 'live'].includes(key))
}

/** `following` compte la séance elle-même. Une nouvelle date ne concerne qu'elle : la série garde ses jours. */
export const canApplyToSeries = (changes: SessionChanges, following: number) =>
  following > 1 && changes.date === undefined
