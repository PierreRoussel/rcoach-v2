import { plural } from '@/lib/group-class/labels'
import type { CoachCalendarSession } from '@/lib/group-class/types'

export function occupancyLabel(session: Pick<CoachCalendarSession, 'confirmed' | 'capacity' | 'waitlisted' | 'status'>) {
  if (session.status === 'cancelled') return 'Annulée'
  const seats = `${session.confirmed}/${session.capacity}`
  if (session.waitlisted > 0) return `${seats} · ${session.waitlisted}\u00a0en attente`
  return session.confirmed >= session.capacity ? `${seats} · complet` : seats
}

export function weekSummary(sessions: CoachCalendarSession[]) {
  const open = sessions.filter((session) => session.status === 'scheduled')
  const taken = open.reduce((sum, session) => sum + session.confirmed, 0)
  const seats = open.reduce((sum, session) => sum + session.capacity, 0)
  return {
    count: open.length,
    taken,
    seats,
    waitlisted: open.reduce((sum, session) => sum + session.waitlisted, 0),
    fill: seats > 0 ? Math.round((taken / seats) * 100) : null,
    sentence: `${plural(open.length, 'séance')} cette semaine, ${plural(taken, 'place prise', 'places prises')} sur ${seats}.`,
  }
}
