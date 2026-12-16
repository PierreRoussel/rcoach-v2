import type { Program } from '@/lib/graphql/operations'

export type ProgramOverviewStatus =
  | 'active'
  | 'upcoming'
  | 'finished'
  | 'draft'
  | 'legacy'

export type ProgramProgressWorkout = {
  coach_program_id: string | null
  program_session_id: string | null
}

export type ProgramOverviewItem = {
  program: Program
  status: ProgramOverviewStatus
  clientName: string | null
  /** Séances planifiées réalisées (une séance réalisée plusieurs fois compte une fois). */
  doneSessions: number
  totalSessions: number
  /** 0–100, arrondi. */
  percent: number
  /** Semaine courante (1-based), bornée à la durée ; null hors période. */
  currentWeek: number | null
  totalWeeks: number
  startDate: string | null
  /** Dernier jour du programme (inclus), ISO `yyyy-mm-dd`. */
  endDate: string | null
}

export type ProgramOverview = {
  /** Programmes attribués à un client, en cours ou à venir. */
  assigned: ProgramOverviewItem[]
  /** Brouillons sans client et anciens programmes « template ». */
  unassigned: ProgramOverviewItem[]
  /** Programmes terminés (statut ou date de fin dépassée). */
  finished: ProgramOverviewItem[]
  clientCount: number
}

const DAY_MS = 86_400_000

function parseIsoDay(value: string): number {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return Date.UTC(year, (month ?? 1) - 1, day ?? 1)
}

function toIsoDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10)
}

export function programEndDate(startDate: string, durationWeeks: number): string {
  return toIsoDay(parseIsoDay(startDate) + (Math.max(1, durationWeeks) * 7 - 1) * DAY_MS)
}

export function resolveProgramOverviewStatus(
  program: Pick<Program, 'is_template' | 'athlete_id' | 'status' | 'start_date' | 'duration_weeks'>,
  todayIso: string,
): ProgramOverviewStatus {
  if (program.is_template) {
    return 'legacy'
  }
  if (program.status === 'completed') {
    return 'finished'
  }
  if (!program.athlete_id || program.status === 'draft') {
    return 'draft'
  }
  if (!program.start_date) {
    return 'active'
  }
  const today = parseIsoDay(todayIso)
  if (today < parseIsoDay(program.start_date)) {
    return 'upcoming'
  }
  const end = programEndDate(program.start_date, program.duration_weeks ?? 1)
  if (today > parseIsoDay(end)) {
    return 'finished'
  }
  return 'active'
}

export function buildProgramOverviewItem(
  program: Program,
  workouts: ProgramProgressWorkout[],
  todayIso: string,
): ProgramOverviewItem {
  const status = resolveProgramOverviewStatus(program, todayIso)
  const sessions = program.program_sessions ?? []
  const sessionIds = new Set(sessions.map((session) => session.id))
  const done = new Set(
    workouts
      .filter(
        (workout) =>
          workout.coach_program_id === program.id &&
          workout.program_session_id != null &&
          sessionIds.has(workout.program_session_id),
      )
      .map((workout) => workout.program_session_id),
  )
  const totalSessions = program.is_template ? program.program_days.length : sessions.length
  const doneSessions = Math.min(done.size, totalSessions)
  const totalWeeks = Math.max(1, program.duration_weeks ?? 1)
  const startDate = program.start_date ?? null
  const endDate = startDate ? programEndDate(startDate, totalWeeks) : null

  let currentWeek: number | null = null
  if (startDate && status === 'active') {
    const elapsedDays = Math.floor((parseIsoDay(todayIso) - parseIsoDay(startDate)) / DAY_MS)
    currentWeek = Math.min(totalWeeks, Math.floor(elapsedDays / 7) + 1)
  }

  return {
    program,
    status,
    clientName: program.athlete?.display_name ?? null,
    doneSessions,
    totalSessions,
    percent: totalSessions > 0 ? Math.round((doneSessions / totalSessions) * 100) : 0,
    currentWeek,
    totalWeeks,
    startDate,
    endDate,
  }
}

const ASSIGNED_ORDER: Record<ProgramOverviewStatus, number> = {
  active: 0,
  upcoming: 1,
  draft: 2,
  legacy: 3,
  finished: 4,
}

/** Répartit les programmes du coach pour la page Programmes. */
export function buildProgramOverview(
  programs: Program[],
  workouts: ProgramProgressWorkout[],
  todayIso: string,
): ProgramOverview {
  const items = programs.map((program) =>
    buildProgramOverviewItem(program, workouts, todayIso),
  )

  const assigned = items
    .filter((item) => item.status === 'active' || item.status === 'upcoming')
    .sort(
      (a, b) =>
        ASSIGNED_ORDER[a.status] - ASSIGNED_ORDER[b.status] ||
        (a.clientName ?? '').localeCompare(b.clientName ?? '', 'fr'),
    )
  const unassigned = items.filter(
    (item) => item.status === 'draft' || item.status === 'legacy',
  )
  const finished = items
    .filter((item) => item.status === 'finished')
    .sort((a, b) => (b.endDate ?? '').localeCompare(a.endDate ?? ''))

  const clientCount = new Set(
    assigned.map((item) => item.program.athlete_id).filter(Boolean),
  ).size

  return { assigned, unassigned, finished, clientCount }
}

export const PROGRAM_OVERVIEW_STATUS_LABEL: Record<ProgramOverviewStatus, string> = {
  active: 'En cours',
  upcoming: 'À venir',
  finished: 'Terminé',
  draft: 'Brouillon',
  legacy: 'Ancien format',
}

/** « 12 janv. → 6 avr. » */
export function formatProgramPeriod(startDate: string | null, endDate: string | null): string | null {
  if (!startDate || !endDate) {
    return null
  }
  const format = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  return `${format.format(new Date(parseIsoDay(startDate)))} → ${format.format(new Date(parseIsoDay(endDate)))}`
}
