import {
  capitalize,
  durationMinutes,
  formatDay,
  formatTimeRange,
  timeZoneNote,
} from '@/lib/group-class/format'
import type { GroupClassAccess, GroupClassLevel } from '@/lib/group-class/types'

export const LEVEL_LABELS: Record<GroupClassLevel, string> = {
  all: 'Tous niveaux',
  beginner: 'Débutant',
  advanced: 'Confirmé',
}

export const ACCESS_OPTIONS: ReadonlyArray<{ value: GroupClassAccess; label: string }> = [
  { value: 'link', label: 'Avec le lien' },
  { value: 'clients', label: 'Mes clients' },
]

export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris'

type Slot = { starts_at: string; ends_at: string; time_zone: string }

/** « 60 min », « 1 h 30 ». */
export function formatDuration(minutes: number): string {
  if (minutes < 90) return `${minutes}\u00a0min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours}\u00a0h\u00a0${String(rest).padStart(2, '0')}` : `${hours}\u00a0h`
}

/** « Mardi 12 janvier 2027 ». */
export const slotDay = (slot: Slot, options: { year?: boolean } = { year: true }) =>
  capitalize(formatDay(slot.starts_at, slot.time_zone, options))

/** « 19 h à 20 h, 60 min », avec le fuseau du lieu s'il diffère de celui de l'appareil. */
export function slotHours(slot: Slot, options: { duration?: boolean } = {}): string {
  const note = timeZoneNote(slot.starts_at, slot.time_zone, deviceTimeZone())
  const hours = formatTimeRange(slot.starts_at, slot.ends_at, slot.time_zone)
  return [
    note ? `${hours} (${note})` : hours,
    ...(options.duration === false
      ? []
      : [formatDuration(durationMinutes(slot.starts_at, slot.ends_at))]),
  ].join(', ')
}

/** « en direct » pour un live RCoach, « en visio » pour le lien du coach. */
export const onlineLabel = (session: { live?: boolean }) => (session.live ? 'en direct' : 'en visio')

export function placeLine(session: { venue: string; venue_address: string }): string {
  return [session.venue, session.venue_address].filter(Boolean).join(', ')
}

/** Accord : `plural(2, 'place')` donne « 2 places ». */
export function plural(count: number, singular: string, many = `${singular}s`): string {
  return `${count}\u00a0${count > 1 ? many : singular}`
}

export const seatsLeft = (count: number) =>
  `${count}\u00a0${count > 1 ? 'places restantes' : 'place restante'}`

export function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}
