import { formatClock, localDateKey, localTimeKey } from '@/lib/group-class/format'
import { plural } from '@/lib/group-class/labels'
import { formatDateKey, formatWeekdays } from '@/lib/group-class/recurrence'
import type { CoachSession } from '@/lib/group-class/types'

const isPast = (session: CoachSession, now: number) => Date.parse(session.ends_at) <= now

/** Chiffres de la fiche : séances passées seulement. Sans appel, personne n'est compté absent. */
export function classStats(sessions: CoachSession[], now: number) {
  const past = sessions.filter((session) => session.status === 'scheduled' && isPast(session, now))
  const sum = (pick: (session: CoachSession) => number) =>
    past.reduce((total, session) => total + pick(session), 0)
  const taken = sum((session) => session.confirmed)
  const seats = sum((session) => session.capacity)
  return {
    past: past.length,
    taken,
    seats,
    fill: seats > 0 ? Math.round((taken / seats) * 100) : null,
    present: sum((session) => session.present),
    absent: sum((session) => session.absent),
    lateCancels: sessions.reduce((total, session) => total + session.late_cancels, 0),
  }
}

export function sessionOutcome(session: CoachSession, now: number): string {
  if (session.status === 'cancelled') return 'Annulée'
  const answered = session.present + session.absent
  if (!isPast(session, now) && answered === 0) return Date.parse(session.starts_at) <= now ? 'En cours' : 'À venir'
  if (answered === 0) return session.confirmed > 0 ? 'Appel à faire' : 'Personne'
  return [
    `${plural(session.present, 'présent')}${session.present_qr > 0 ? ` dont ${session.present_qr} par QR` : ''}`,
    session.absent > 0 ? plural(session.absent, 'absent') : '',
    session.confirmed > answered ? `${session.confirmed - answered} à confirmer` : '',
  ]
    .filter(Boolean)
    .join(', ')
}

/** « Le mardi à 19 h, du 5 janvier au 23 mars 2027 ». */
export function classRhythm(sessions: CoachSession[]): string {
  const open = sessions.filter((session) => session.status === 'scheduled')
  if (open.length === 0) return 'Aucune séance prévue'
  const dates = open.map((session) => localDateKey(session.starts_at, session.time_zone))
  const times = new Set(open.map((session) => localTimeKey(session.starts_at, session.time_zone)))
  const at = times.size === 1 ? ` à ${formatClock([...times][0])}` : ''
  const short = (date: string, year: boolean) => formatDateKey(date, { year }).replace(/^\S+ /, '')
  const first = dates[0]
  const last = dates[dates.length - 1]
  if (first === last) {
    const day = formatDateKey(first, { year: true })
    return `${day.charAt(0).toUpperCase()}${day.slice(1)}${at}`
  }
  const days = formatWeekdays(dates)
  return `${days.charAt(0).toUpperCase()}${days.slice(1)}${at}, du ${short(first, first.slice(0, 4) !== last.slice(0, 4))} au ${short(last, true)}`
}

/** Fenêtre de dates affichée d'abord : la dernière passée et les prochaines. */
export function sessionWindow(sessions: CoachSession[], now: number, size = 7): CoachSession[] {
  const next = sessions.findIndex((session) => !isPast(session, now))
  const from = next === -1 ? sessions.length - size : Math.min(next - 2, sessions.length - size)
  return sessions.slice(Math.max(0, from), Math.max(0, from) + size)
}
