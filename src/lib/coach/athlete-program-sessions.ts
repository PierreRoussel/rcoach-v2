import { scheduledDateForSession } from '@/lib/coach/program-builder'

export type AthleteSessionStatus = 'done' | 'today' | 'upcoming' | 'missed'

type SessionLike = { id: string; week_index: number; day_of_week: number }

export type ClassifiedSession<T extends SessionLike> = {
  session: T
  date: Date | null
  status: AthleteSessionStatus
}

function startOfDay(date: Date) {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

/**
 * Statut de chaque séance du plan coach côté athlète (audit P1-01) :
 * faite (séance enregistrée avec ce `program_session_id`), du jour, à venir ou en
 * retard. Les séances faites ou ratées restent visibles au lieu de disparaître.
 */
export function classifyProgramSessions<T extends SessionLike>(
  startDate: string | null | undefined,
  sessions: T[],
  doneSessionIds: ReadonlySet<string>,
  now = new Date(),
): ClassifiedSession<T>[] {
  const today = startOfDay(now).getTime()
  return sessions
    .map((session) => {
      const date = scheduledDateForSession(startDate, session.week_index, session.day_of_week)
      const day = date ? startOfDay(date).getTime() : null
      let status: AthleteSessionStatus
      if (doneSessionIds.has(session.id)) status = 'done'
      else if (day == null || day > today) status = 'upcoming'
      else if (day === today) status = 'today'
      else status = 'missed'
      return { session, date, status }
    })
    .sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity))
}

/**
 * Sélection affichée : retards récents (14 jours), séances faites des 7 derniers
 * jours, puis séances du jour et à venir, dans l'ordre chronologique.
 */
export function pickVisibleSessions<T extends SessionLike>(
  classified: ClassifiedSession<T>[],
  now = new Date(),
  limit = 6,
): ClassifiedSession<T>[] {
  const today = startOfDay(now).getTime()
  const day = 24 * 60 * 60 * 1000
  return classified
    .filter(({ status, date }) => {
      const time = date ? startOfDay(date).getTime() : null
      if (status === 'missed') return time != null && today - time <= 14 * day
      if (status === 'done') return time == null || today - time <= 7 * day
      return true
    })
    .slice(0, limit)
}

export const ATHLETE_SESSION_STATUS_LABELS: Record<AthleteSessionStatus, string> = {
  done: 'Faite',
  today: 'Aujourd’hui',
  upcoming: 'À venir',
  missed: 'En retard',
}
