import { addDays, differenceInCalendarDays, format, subDays } from 'date-fns'
import { fr } from 'date-fns/locale'

import {
  dateKey,
  pairPlannedSessions,
  plannedSessionsFromPrograms,
  type InsightProgram,
  type InsightWorkout,
  type PlannedSession,
} from '@/lib/coach/client-insights'
import type { CoachEvent } from '@/lib/coach/coach-events'

/** Profondeur du fil d'actualité du coach. */
export const ACTIVITY_WINDOW_DAYS = 30
/** Sans visite enregistrée, seules les séances ratées récentes comptent comme nouvelles. */
const FIRST_VISIT_UNREAD_DAYS = 2

export type CoachActivityKind = 'done' | 'missed' | 'accepted' | 'ended'

export type CoachActivityEntry = {
  id: string
  kind: CoachActivityKind
  athleteId: string
  clientName: string
  /** « a fait sa séance de lundi », affiché après le nom du client. */
  text: string
  /** Nom de la séance concernée. */
  detail: string | null
  /** Date ISO de tri et de regroupement. */
  at: string
  unread: boolean
  workoutId: string | null
  /** Fiche accessible : faux pour un ancien client. */
  hasRecord: boolean
  /** Notifications à marquer comme lues quand le coach ouvre l'entrée. */
  eventIds: string[]
}

export type ActivityClient = {
  athleteId: string
  name: string
  active: boolean
  /** Début du suivi : ce qui précède n'est pas une nouvelle. */
  since: string | null
}

export type CoachActivityInput = {
  clients: ActivityClient[]
  workouts: Array<InsightWorkout & { user_id: string }>
  programs: Array<InsightProgram & { athlete_id: string }>
  events: CoachEvent[]
  /** Dernier « Tout marquer comme lu » : les séances ratées n'ont pas de ligne en base. */
  seenAt: string | null
  now?: Date
}

/** « d’aujourd’hui », « d’hier », « de lundi », « du 12 décembre ». */
export function sessionDayPhrase(key: string, now = new Date()): string {
  const date = new Date(`${key}T12:00:00`)
  const days = differenceInCalendarDays(now, date)
  if (days === 0) return 'd’aujourd’hui'
  if (days === 1) return 'd’hier'
  if (days > 1 && days < 7) return `de ${format(date, 'EEEE', { locale: fr })}`
  if (days === -1) return 'de demain'
  return `du ${format(date, 'd MMMM', { locale: fr })}`
}

function clientEntries(
  client: ActivityClient,
  input: CoachActivityInput,
  unreadByWorkout: Map<string, CoachEvent>,
  now: Date,
): CoachActivityEntry[] {
  const from = subDays(now, ACTIVITY_WINDOW_DAYS)
  const start = client.since && new Date(client.since) > from ? new Date(client.since) : from
  const startKey = dateKey(start)
  const todayKey = dateKey(now)
  const workouts = input.workouts.filter((workout) => workout.user_id === client.athleteId)
  const programs = input.programs.filter(
    (program) => program.athlete_id === client.athleteId && program.status !== 'draft',
  )
  // Séances à venir liées directement : une séance faite en avance garde son jour prévu.
  const linkedIds = new Set(workouts.map((workout) => workout.program_session_id).filter(Boolean))
  const planned = plannedSessionsFromPrograms(programs).filter(
    (session) => session.dateKey <= todayKey || linkedIds.has(session.id),
  )
  const pairs = pairPlannedSessions(planned, workouts)
  const plannedByWorkout = new Map<string, PlannedSession>()
  for (const session of planned) {
    const workout = pairs.get(session.id)
    if (workout) plannedByWorkout.set(workout.id, session)
  }

  const done = workouts
    .filter((workout) => new Date(workout.started_at) >= start)
    .map((workout): CoachActivityEntry => {
      const session = plannedByWorkout.get(workout.id)
      const event = unreadByWorkout.get(workout.id)
      return {
        id: `done:${workout.id}`,
        kind: 'done',
        athleteId: client.athleteId,
        clientName: client.name,
        text: session ? `a fait sa séance ${sessionDayPhrase(session.dateKey, now)}` : 'a fait une séance libre',
        detail: workout.title?.trim() || session?.title || null,
        at: workout.ended_at ?? workout.started_at,
        unread: Boolean(event),
        workoutId: workout.id,
        hasRecord: true,
        eventIds: event ? [event.id] : [],
      }
    })

  const seenAt = input.seenAt ? new Date(input.seenAt) : subDays(now, FIRST_VISIT_UNREAD_DAYS)
  const missed = planned
    .filter(
      (session) => session.dateKey >= startKey && session.dateKey < todayKey && !pairs.has(session.id),
    )
    .map((session): CoachActivityEntry => {
      // Ratée une fois la journée terminée : l'information date de minuit.
      const at = addDays(new Date(`${session.dateKey}T00:00:00`), 1)
      return {
        id: `missed:${session.id}`,
        kind: 'missed',
        athleteId: client.athleteId,
        clientName: client.name,
        text: `a raté sa séance ${sessionDayPhrase(session.dateKey, now)}`,
        detail: session.title,
        at: at.toISOString(),
        unread: at > seenAt,
        workoutId: null,
        hasRecord: true,
        eventIds: [],
      }
    })

  return [...done, ...missed]
}

/** Fil d'actualité du coach : séances faites ou ratées, arrivées et départs, du plus récent au plus ancien. */
export function buildCoachActivity(input: CoachActivityInput): CoachActivityEntry[] {
  const now = input.now ?? new Date()
  const from = subDays(now, ACTIVITY_WINDOW_DAYS)
  const unreadByWorkout = new Map(
    input.events
      .filter((event) => event.kind === 'workout_completed' && event.workout_id && !event.read_at)
      .map((event) => [event.workout_id!, event]),
  )
  const clients = new Map(input.clients.map((client) => [client.athleteId, client]))
  const knownWorkouts = new Set(input.workouts.map((workout) => workout.id))
  const entries = [...clients.values()]
    .filter((client) => client.active)
    .flatMap((client) => clientEntries(client, input, unreadByWorkout, now))

  for (const event of new Map(input.events.map((item) => [item.id, item])).values()) {
    if (!event.athlete_id || new Date(event.created_at) < from) continue
    if (event.kind === 'workout_completed') {
      const client = clients.get(event.athlete_id)
      if (!client?.active || !event.workout_id || event.read_at || knownWorkouts.has(event.workout_id)) continue
      // Notification plus fraîche que les séances en cache : la nouvelle s'affiche sans attendre le détail.
      entries.push({
        id: `done:${event.workout_id}`,
        kind: 'done',
        athleteId: client.athleteId,
        clientName: client.name,
        text: 'a fait une séance',
        detail: null,
        at: event.created_at,
        unread: true,
        workoutId: event.workout_id,
        hasRecord: true,
        eventIds: [event.id],
      })
      continue
    }
    const accepted = event.kind === 'accepted'
    entries.push({
      id: `event:${event.id}`,
      kind: accepted ? 'accepted' : 'ended',
      athleteId: event.athlete_id,
      clientName: clients.get(event.athlete_id)?.name ?? 'Un ancien client',
      text: accepted ? 'a accepté votre invitation' : 'ne fait plus partie de votre suivi',
      detail: null,
      at: event.created_at,
      unread: !event.read_at,
      workoutId: null,
      hasRecord: clients.get(event.athlete_id)?.active ?? false,
      eventIds: event.read_at ? [] : [event.id],
    })
  }

  return entries.sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime() || a.clientName.localeCompare(b.clientName, 'fr'),
  )
}

export type ActivityFilter = 'all' | 'done' | 'missed'

export function filterCoachActivity(entries: CoachActivityEntry[], filter: ActivityFilter): CoachActivityEntry[] {
  return filter === 'all' ? entries : entries.filter((entry) => entry.kind === filter)
}

export type ActivityDay = { key: string; label: string; entries: CoachActivityEntry[] }

/** Regroupe par jour : « Aujourd’hui », « Hier », puis « lundi 21 décembre ». */
export function groupActivityByDay(entries: CoachActivityEntry[], now = new Date()): ActivityDay[] {
  const days = new Map<string, ActivityDay>()
  for (const entry of entries) {
    const date = new Date(entry.at)
    const key = dateKey(date)
    const age = differenceInCalendarDays(now, date)
    const label =
      age === 0 ? 'Aujourd’hui' : age === 1 ? 'Hier' : format(date, 'EEEE d MMMM', { locale: fr })
    const day = days.get(key) ?? { key, label, entries: [] }
    day.entries.push(entry)
    days.set(key, day)
  }
  return [...days.values()]
}

/** « 9+ » au-delà de 9 ; null sans nouveauté. */
export function activityBadgeLabel(unread: number): string | null {
  if (unread <= 0) return null
  return unread > 9 ? '9+' : String(unread)
}
