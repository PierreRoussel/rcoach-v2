import { addDays, format, parseISO, startOfISOWeek } from 'date-fns'

import { localDateKey, localTimeKey } from '@/lib/group-class/format'

/** Lundi de la semaine d'une date « 2027-01-12 ». */
export function weekStart(dateKey: string | undefined, now = new Date()): Date {
  const date = dateKey ? parseISO(`${dateKey}T12:00:00`) : now
  return startOfISOWeek(Number.isNaN(date.getTime()) ? now : date)
}

export const weekDays = (start: Date) =>
  Array.from({ length: 7 }, (_, index) => format(addDays(start, index), 'yyyy-MM-dd'))

const month = (date: Date) => new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(date)

/** « 11 – 17 janvier 2027 », « 28 décembre – 3 janvier 2027 ». */
export function weekLabel(start: Date): string {
  const end = addDays(start, 6)
  const from = start.getMonth() === end.getMonth() ? `${start.getDate()}` : `${start.getDate()} ${month(start)}`
  return `${from} – ${end.getDate()} ${month(end)} ${end.getFullYear()}`
}

type Timed = { id: string; starts_at: string; ends_at: string; time_zone: string }

export type PlacedSession<T> = {
  session: T
  /** Heures depuis minuit, à l'heure du lieu. */
  start: number
  hours: number
  /** Colonne et nombre de colonnes quand des séances se chevauchent. */
  lane: number
  lanes: number
}

/** Place les séances d'une journée côte à côte quand elles se chevauchent. */
export function placeDaySessions<T extends Timed>(sessions: T[]): PlacedSession<T>[] {
  // Une séance courte occupe au moins une heure à l'écran : son texte doit tenir.
  const minHours = 1.1
  const placed: PlacedSession<T>[] = []
  let cluster: PlacedSession<T>[] = []
  let clusterEnd = -1
  const close = () => {
    const lanes = Math.max(0, ...cluster.map((item) => item.lane + 1))
    for (const item of cluster) item.lanes = lanes
    cluster = []
  }
  for (const session of [...sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const [hour, minute] = localTimeKey(session.starts_at, session.time_zone).split(':').map(Number)
    const start = hour + minute / 60
    const hours = Math.max(
      minHours,
      (Date.parse(session.ends_at) - Date.parse(session.starts_at)) / 3_600_000,
    )
    if (start >= clusterEnd) close()
    const busy = new Set(
      cluster.filter((item) => item.start + item.hours > start).map((item) => item.lane),
    )
    let lane = 0
    while (busy.has(lane)) lane += 1
    const item = { session, start, hours, lane, lanes: 1 }
    cluster.push(item)
    placed.push(item)
    clusterEnd = Math.max(clusterEnd, start + hours)
  }
  close()
  return placed
}

/** Plage d'heures affichée : au moins 8 h à 20 h, élargie si une séance en sort. */
export function visibleHours(sessions: Timed[]): { from: number; to: number } {
  const placed = sessions.flatMap((session) => placeDaySessions([session]))
  return {
    from: Math.min(8, ...placed.map((item) => Math.floor(item.start))),
    to: Math.min(24, Math.max(20, ...placed.map((item) => Math.ceil(item.start + item.hours)))),
  }
}

export function groupByDay<T extends Timed>(sessions: T[]): Map<string, T[]> {
  const days = new Map<string, T[]>()
  for (const session of sessions) {
    const key = localDateKey(session.starts_at, session.time_zone)
    days.set(key, [...(days.get(key) ?? []), session])
  }
  return days
}
