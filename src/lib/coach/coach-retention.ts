import { addMonths, differenceInCalendarDays, format, startOfMonth, subDays, subMonths } from 'date-fns'
import { fr } from 'date-fns/locale'

import {
  dateKey,
  matchPlannedSessions,
  plannedSessionsFromPrograms,
  type InsightProgram,
} from '@/lib/coach/client-insights'
import { buildCoachWatchlist, WATCHLIST_WORKOUT_WINDOW_DAYS } from '@/lib/coach/coach-watchlist'

/**
 * SPEC-COACH-015 (partiel) — tableau de bord de rétention de la page Statistiques.
 * Fonctions pures. Sources : relations coach_clients, séances et programmes uniquement ;
 * aucune donnée soumise à l'opt-in de l'athlète (poids, nutrition) n'est lue.
 * Toutes les dates sont lues dans le fuseau local du coach.
 *
 * Limite connue : à l'archivage, le coach perd l'accès aux séances de l'ancien client
 * (permission Hasura sur la relation active). Ses mois de suivi passés sont donc
 * comptés « activité non visible », jamais « en pause ».
 */

/** Nombre de mois affichés (mois en cours compris). */
export const RETENTION_MONTHS = 12
/** Paliers du taux de rétention, en jours depuis l'arrivée. */
export const RETENTION_MILESTONES = [30, 60, 90] as const
/** Plafond de la requête de séances (sécurité) : au-delà, les chiffres sont signalés incomplets. */
export const RETENTION_WORKOUT_LIMIT = 10_000

export type RetentionRelation = {
  id: string
  athlete_id: string | null
  status: 'pending' | 'active' | 'archived'
  created_at: string
  archived_at?: string | null
  last_invited_at?: string | null
  invited_email?: string | null
  contact_email?: string | null
  label: string
}

export type RetentionWorkout = {
  user_id: string
  started_at: string
  program_session_id?: string | null
}

export type RetentionProgram = InsightProgram & { athlete_id: string }

export type RetentionMonth = {
  /** « 2026-12 » */
  monthKey: string
  /** « déc. 2026 » */
  label: string
  /** Suivis ce mois-ci avec au moins une séance. */
  active: number
  /** Suivis ce mois-ci, relation toujours active, sans aucune séance dans le mois. */
  paused: number
  /** Suivis ce mois-ci mais archivés depuis : séances plus visibles. */
  hidden: number
  /** Relations commencées dans le mois. */
  arrived: number
  /** Relations archivées dans le mois. */
  left: number
  /** Séances prévues dues dans le mois (avant aujourd'hui), clients actuels uniquement. */
  planned: number
  /** Parmi elles, séances faites (lien direct ou ±1 jour). */
  plannedDone: number
  /** plannedDone / planned en %, null sans séance prévue. */
  adherencePct: number | null
}

export type RetentionMilestone = {
  days: (typeof RETENTION_MILESTONES)[number]
  /** Clients arrivés il y a au moins `days` jours. */
  eligible: number
  /** Parmi eux, clients encore suivis `days` jours après leur arrivée. */
  retained: number
  ratePct: number | null
}

export type CoachRetention = {
  months: RetentionMonth[]
  milestones: RetentionMilestone[]
  /** Clients pris en compte (relations acceptées, hors profil du coach). */
  clientCount: number
  /** Durée moyenne de suivi en jours (jusqu'à l'archivage, sinon jusqu'à aujourd'hui). */
  averageFollowDays: number | null
  /** Adhérence sur toute la période affichée, en %. */
  adherencePct: number | null
  /** Clients actuels signalés par « Qui a besoin de vous » (hors invitations). */
  atRiskCount: number
  /** Clients à risque en priorité haute. */
  atRiskHighCount: number
}

export type RetentionInput = {
  relations: RetentionRelation[]
  workouts: RetentionWorkout[]
  programs: RetentionProgram[]
  selfId?: string | null
  now?: Date
  months?: number
}

type FollowedClient = {
  relation: RetentionRelation
  athleteId: string
  start: Date
  /** Date d'archivage, null si la relation est toujours active. */
  end: Date | null
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function percent(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null
}

function monthKeyOf(date: Date): string {
  return format(date, 'yyyy-MM')
}

/**
 * Relations prises en compte : acceptées au moins une fois (athlete_id renseigné),
 * active ou archivée, hors profil sportif du coach. Les invitations en attente et
 * les invitations archivées sans réponse sont ignorées.
 */
function followedClients(relations: RetentionRelation[], selfId: string | null | undefined): FollowedClient[] {
  const clients: FollowedClient[] = []
  for (const relation of relations) {
    if (relation.status === 'pending' || !relation.athlete_id) continue
    if (selfId && relation.athlete_id === selfId) continue
    const start = parseDate(relation.created_at)
    if (!start) continue
    const end = relation.status === 'archived' ? (parseDate(relation.archived_at) ?? start) : null
    clients.push({ relation, athleteId: relation.athlete_id, start, end })
  }
  return clients
}

/** Bornes locales des `count` derniers mois, du plus ancien au mois en cours. */
export function lastMonths(now: Date, count: number): Array<{ start: Date; end: Date; key: string; label: string }> {
  const current = startOfMonth(now)
  return Array.from({ length: count }, (_, index) => {
    const start = subMonths(current, count - 1 - index)
    return {
      start,
      end: addMonths(start, 1),
      key: monthKeyOf(start),
      label: format(start, 'MMM yyyy', { locale: fr }),
    }
  })
}

export function buildCoachRetention(input: RetentionInput): CoachRetention {
  const now = input.now ?? new Date()
  const monthCount = input.months ?? RETENTION_MONTHS
  const clients = followedClients(input.relations, input.selfId)
  const todayKey = dateKey(now)

  // Mois avec au moins une séance, par athlète (relations actives uniquement : seules visibles).
  const activeMonthsByAthlete = new Map<string, Set<string>>()
  const workoutsByAthlete = new Map<string, RetentionWorkout[]>()
  for (const workout of input.workouts) {
    const date = parseDate(workout.started_at)
    if (!date) continue
    const months = activeMonthsByAthlete.get(workout.user_id) ?? new Set<string>()
    months.add(monthKeyOf(date))
    activeMonthsByAthlete.set(workout.user_id, months)
    const list = workoutsByAthlete.get(workout.user_id) ?? []
    list.push(workout)
    workoutsByAthlete.set(workout.user_id, list)
  }

  // Séances prévues dues et faites, par mois (clients actuels, pendant leur suivi).
  const plannedByMonth = new Map<string, { planned: number; done: number }>()
  for (const client of clients) {
    if (client.end) continue
    const startKey = dateKey(client.start)
    const programs = input.programs.filter((program) => program.athlete_id === client.athleteId)
    const due = plannedSessionsFromPrograms(programs).filter(
      (session) => session.dateKey >= startKey && session.dateKey < todayKey,
    )
    if (due.length === 0) continue
    const workouts = (workoutsByAthlete.get(client.athleteId) ?? []).map((workout) => ({
      id: `${workout.user_id}:${workout.started_at}`,
      started_at: workout.started_at,
      program_session_id: workout.program_session_id ?? null,
      workout_exercises: [],
    }))
    const done = matchPlannedSessions(due, workouts)
    for (const session of due) {
      const key = session.dateKey.slice(0, 7)
      const bucket = plannedByMonth.get(key) ?? { planned: 0, done: 0 }
      bucket.planned += 1
      if (done.has(session.id)) bucket.done += 1
      plannedByMonth.set(key, bucket)
    }
  }

  const months: RetentionMonth[] = lastMonths(now, monthCount).map((month) => {
    let active = 0
    let paused = 0
    let hidden = 0
    let arrived = 0
    let left = 0
    for (const client of clients) {
      if (client.start >= month.start && client.start < month.end) arrived += 1
      if (client.end && client.end >= month.start && client.end < month.end) left += 1
      const followed = client.start < month.end && (client.end == null || client.end >= month.start)
      if (!followed) continue
      if (client.end) hidden += 1
      else if (activeMonthsByAthlete.get(client.athleteId)?.has(month.key)) active += 1
      else paused += 1
    }
    const adherence = plannedByMonth.get(month.key) ?? { planned: 0, done: 0 }
    return {
      monthKey: month.key,
      label: month.label,
      active,
      paused,
      hidden,
      arrived,
      left,
      planned: adherence.planned,
      plannedDone: adherence.done,
      adherencePct: percent(adherence.done, adherence.planned),
    }
  })

  const milestones: RetentionMilestone[] = RETENTION_MILESTONES.map((days) => {
    let eligible = 0
    let retained = 0
    for (const client of clients) {
      if (differenceInCalendarDays(now, client.start) < days) continue
      eligible += 1
      if (differenceInCalendarDays(client.end ?? now, client.start) >= days) retained += 1
    }
    return { days, eligible, retained, ratePct: percent(retained, eligible) }
  })

  const averageFollowDays =
    clients.length > 0
      ? Math.round(
          clients.reduce(
            (sum, client) => sum + Math.max(0, differenceInCalendarDays(client.end ?? now, client.start)),
            0,
          ) / clients.length,
        )
      : null

  const totalPlanned = months.reduce((sum, month) => sum + month.planned, 0)
  const totalDone = months.reduce((sum, month) => sum + month.plannedDone, 0)

  // Mêmes signaux et même fenêtre que le bloc « Qui a besoin de vous » du tableau de bord.
  const windowStart = subDays(now, WATCHLIST_WORKOUT_WINDOW_DAYS).toISOString()
  const watchlist = buildCoachWatchlist({
    relations: input.relations,
    workouts: input.workouts
      .filter((workout) => (parseDate(workout.started_at)?.toISOString() ?? '') >= windowStart)
      .map((workout) => ({
        id: `${workout.user_id}:${workout.started_at}`,
        user_id: workout.user_id,
        started_at: workout.started_at,
        program_session_id: workout.program_session_id ?? null,
        workout_exercises: [],
      })),
    programs: input.programs,
    selfId: input.selfId,
    now,
  }).filter((item) => item.kind === 'client')

  return {
    months,
    milestones,
    clientCount: clients.length,
    averageFollowDays,
    adherencePct: percent(totalDone, totalPlanned),
    atRiskCount: watchlist.length,
    atRiskHighCount: watchlist.filter((item) => item.severity === 'high').length,
  }
}

/** « 3 mois et 12 jours », « 20 jours », « 1 an et 2 mois » (mois de 30 jours). */
export function formatFollowDuration(days: number): string {
  if (days < 30) return `${days} jour${days > 1 ? 's' : ''}`
  const totalMonths = Math.floor(days / 30)
  const restDays = days - totalMonths * 30
  const years = Math.floor(totalMonths / 12)
  const monthsLeft = totalMonths % 12
  const parts: string[] = []
  if (years > 0) parts.push(`${years} an${years > 1 ? 's' : ''}`)
  if (monthsLeft > 0) parts.push(`${monthsLeft} mois`)
  if (years === 0 && restDays > 0) parts.push(`${restDays} jour${restDays > 1 ? 's' : ''}`)
  return parts.join(' et ')
}
