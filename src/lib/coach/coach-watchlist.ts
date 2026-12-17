import { differenceInCalendarDays, format, startOfWeek, subDays } from 'date-fns'
import { fr } from 'date-fns/locale'

import {
  dateKey,
  matchPlannedSessions,
  plannedSessionsFromPrograms,
  type InsightProgram,
  type InsightWorkout,
} from '@/lib/coach/client-insights'
import { programEndDate, resolveProgramOverviewStatus } from '@/lib/coach/program-overview'

/**
 * SPEC-COACH-011 (partiel) — bloc « Qui a besoin de vous » du tableau de bord.
 * Signaux simples et explicables, calculés uniquement à partir des données déjà
 * chargées par le tableau de bord (séances, programmes, relations coach_clients) :
 * aucune donnée soumise à l'opt-in de l'athlète (poids, nutrition) n'est utilisée.
 * Toutes les dates sont lues dans le fuseau local du coach.
 */
export const WATCHLIST_THRESHOLDS = {
  /** Aucune séance depuis N jours calendaires. */
  inactiveDays: 7,
  /** Au-delà, l'inactivité devient prioritaire. */
  inactiveHighDays: 14,
  /** Un client suivi depuis moins de N jours n'est pas signalé. */
  newClientGraceDays: 7,
  /** Invitation sans réponse depuis plus de N jours. */
  pendingInviteDays: 5,
  /** Fenêtre de référence pour la fréquence (semaines avant les 7 derniers jours). */
  frequencyBaselineWeeks: 4,
  /** Moyenne de référence minimale (séances / semaine) pour parler de baisse. */
  frequencyMinBaseline: 2,
  /** Baisse « nette » : les 7 derniers jours tombent à la moitié de la moyenne ou moins. */
  frequencyDropRatio: 0.5,
  /** Séances prévues non faites cette semaine à partir desquelles c'est prioritaire. */
  missedHighCount: 2,
} as const

/** Fenêtre de séances chargée par le tableau de bord (PORTFOLIO_WORKOUT_DAYS). */
export const WATCHLIST_WORKOUT_WINDOW_DAYS = 56

export type WatchSignalKind =
  | 'inactive'
  | 'missed_planned'
  | 'frequency_drop'
  | 'program_ended'
  | 'pending_invite'

export type WatchSeverity = 'high' | 'medium' | 'low'

export type WatchSignal = {
  kind: WatchSignalKind
  severity: WatchSeverity
  /** Raison en clair, affichée telle quelle. */
  reason: string
}

export type WatchAction = 'open_record' | 'assign_program' | 'email' | 'resend_invite'

export type WatchItem = {
  /** Identifiant stable (athlète, sinon relation coach_clients). */
  key: string
  kind: 'client' | 'invite'
  athleteId: string | null
  label: string
  /** Adresse pour écrire au client (fiche, sinon invitation). */
  email: string | null
  signals: WatchSignal[]
  severity: WatchSeverity
  actions: WatchAction[]
}

export type WatchlistRelation = {
  id: string
  athlete_id: string | null
  status: 'pending' | 'active' | 'archived'
  created_at: string
  last_invited_at?: string | null
  invited_email?: string | null
  contact_email?: string | null
  label: string
}

export type WatchlistInput = {
  relations: WatchlistRelation[]
  workouts: Array<InsightWorkout & { user_id: string }>
  programs: Array<
    InsightProgram & {
      athlete_id: string
      start_date?: string | null
      duration_weeks?: number | null
      status?: string | null
    }
  >
  /** Le profil sportif du coach n'est jamais signalé. */
  selfId?: string | null
  now?: Date
}

const SEVERITY_RANK: Record<WatchSeverity, number> = { high: 0, medium: 1, low: 2 }

function pluralDays(days: number): string {
  return `${days} jour${days > 1 ? 's' : ''}`
}

function maxSeverity(signals: WatchSignal[]): WatchSeverity {
  return signals.reduce<WatchSeverity>(
    (best, signal) => (SEVERITY_RANK[signal.severity] < SEVERITY_RANK[best] ? signal.severity : best),
    'low',
  )
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function shortDate(iso: string): string {
  return format(new Date(`${iso.slice(0, 10)}T12:00:00`), 'd MMM', { locale: fr })
}

function inactivitySignal(
  workouts: WatchlistInput['workouts'],
  since: Date | null,
  now: Date,
): WatchSignal | null {
  const { inactiveDays, inactiveHighDays } = WATCHLIST_THRESHOLDS
  const last = workouts.reduce<string | null>(
    (latest, workout) => (latest == null || workout.started_at > latest ? workout.started_at : latest),
    null,
  )
  if (last) {
    const days = differenceInCalendarDays(now, new Date(last))
    if (days < inactiveDays) return null
    return {
      kind: 'inactive',
      severity: days >= inactiveHighDays ? 'high' : 'medium',
      reason: `Aucune séance depuis ${pluralDays(days)}`,
    }
  }
  const followedDays = since ? differenceInCalendarDays(now, since) : null
  if (followedDays != null && followedDays < WATCHLIST_WORKOUT_WINDOW_DAYS) {
    return {
      kind: 'inactive',
      severity: followedDays >= inactiveHighDays ? 'high' : 'medium',
      reason: `Aucune séance depuis son arrivée, il y a ${pluralDays(followedDays)}`,
    }
  }
  return {
    kind: 'inactive',
    severity: 'high',
    reason: `Aucune séance depuis plus de ${WATCHLIST_WORKOUT_WINDOW_DAYS / 7} semaines`,
  }
}

/** Séances planifiées de la semaine calendaire (lundi → hier) non faites. */
function missedThisWeekSignal(
  workouts: WatchlistInput['workouts'],
  programs: WatchlistInput['programs'],
  now: Date,
): WatchSignal | null {
  const mondayKey = dateKey(startOfWeek(now, { weekStartsOn: 1 }))
  const todayKey = dateKey(now)
  const due = plannedSessionsFromPrograms(programs).filter(
    (session) => session.dateKey >= mondayKey && session.dateKey < todayKey,
  )
  if (due.length === 0) return null
  const done = matchPlannedSessions(due, workouts)
  const missed = due.length - done.size
  if (missed <= 0) return null
  return {
    kind: 'missed_planned',
    severity: missed >= WATCHLIST_THRESHOLDS.missedHighCount ? 'high' : 'medium',
    reason:
      missed === 1
        ? `1 séance prévue non faite cette semaine (sur ${due.length})`
        : `${missed} séances prévues non faites cette semaine (sur ${due.length})`,
  }
}

/** 7 derniers jours comparés à la moyenne hebdomadaire des 4 semaines d'avant. */
function frequencyDropSignal(workouts: WatchlistInput['workouts'], now: Date): WatchSignal | null {
  const { frequencyBaselineWeeks, frequencyMinBaseline, frequencyDropRatio } = WATCHLIST_THRESHOLDS
  const todayKey = dateKey(now)
  const recentFromKey = dateKey(subDays(now, 6))
  const baselineFromKey = dateKey(subDays(now, 6 + frequencyBaselineWeeks * 7))
  let recent = 0
  let baseline = 0
  for (const workout of workouts) {
    const key = dateKey(new Date(workout.started_at))
    if (key > todayKey) continue
    if (key >= recentFromKey) recent += 1
    else if (key >= baselineFromKey) baseline += 1
  }
  const average = baseline / frequencyBaselineWeeks
  // Sans séance récente, c'est le signal d'inactivité qui parle.
  if (recent === 0 || average < frequencyMinBaseline || recent > average * frequencyDropRatio) return null
  const rounded = Math.round(average * 10) / 10
  return {
    kind: 'frequency_drop',
    severity: 'medium',
    reason: `Fréquence en baisse : ${recent} séance${recent > 1 ? 's' : ''} en 7 jours contre ${String(rounded).replace('.', ',')} par semaine avant`,
  }
}

/** Dernier programme terminé, sans programme en cours ni à venir. */
function programEndedSignal(programs: WatchlistInput['programs'], now: Date): WatchSignal | null {
  const todayKey = dateKey(now)
  const statuses = programs
    .filter((program) => !program.is_template)
    .map((program) => ({
      program,
      status: resolveProgramOverviewStatus(
        {
          is_template: Boolean(program.is_template),
          athlete_id: program.athlete_id,
          status: program.status ?? 'active',
          start_date: program.start_date ?? null,
          duration_weeks: program.duration_weeks ?? null,
        },
        todayKey,
      ),
    }))
  if (statuses.some((entry) => entry.status === 'active' || entry.status === 'upcoming')) return null
  const finished = statuses
    .filter((entry) => entry.status === 'finished')
    .map((entry) => ({
      name: entry.program.name,
      end: entry.program.start_date
        ? programEndDate(entry.program.start_date, entry.program.duration_weeks ?? 1)
        : null,
    }))
    .sort((a, b) => (b.end ?? '').localeCompare(a.end ?? ''))[0]
  if (!finished) return null
  return {
    kind: 'program_ended',
    severity: 'medium',
    reason: finished.end
      ? `Programme « ${finished.name} » terminé le ${shortDate(finished.end)}, aucun suivant`
      : `Programme « ${finished.name} » terminé, aucun suivant`,
  }
}

function sortItems(items: WatchItem[]): WatchItem[] {
  return items.sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      Number(a.kind === 'invite') - Number(b.kind === 'invite') ||
      b.signals.length - a.signals.length ||
      a.label.localeCompare(b.label, 'fr'),
  )
}

/** Clients actifs et invitations qui demandent une action du coach, du plus urgent au moins urgent. */
export function buildCoachWatchlist(input: WatchlistInput): WatchItem[] {
  const now = input.now ?? new Date()
  const items: WatchItem[] = []

  for (const relation of input.relations) {
    if (relation.status === 'pending') {
      const invitedAt = parseDate(relation.last_invited_at) ?? parseDate(relation.created_at)
      if (!invitedAt) continue
      const days = differenceInCalendarDays(now, invitedAt)
      if (days <= WATCHLIST_THRESHOLDS.pendingInviteDays) continue
      const signals: WatchSignal[] = [
        { kind: 'pending_invite', severity: 'low', reason: `Invitation sans réponse depuis ${pluralDays(days)}` },
      ]
      items.push({
        key: `invite:${relation.id}`,
        kind: 'invite',
        athleteId: null,
        label: relation.label,
        email: relation.invited_email ?? relation.contact_email ?? null,
        signals,
        severity: 'low',
        actions: ['resend_invite'],
      })
      continue
    }

    if (relation.status !== 'active' || !relation.athlete_id) continue
    if (input.selfId && relation.athlete_id === input.selfId) continue
    const since = parseDate(relation.created_at)
    if (since && differenceInCalendarDays(now, since) < WATCHLIST_THRESHOLDS.newClientGraceDays) continue

    const athleteId = relation.athlete_id
    const workouts = input.workouts.filter((workout) => workout.user_id === athleteId)
    const programs = input.programs.filter((program) => program.athlete_id === athleteId)
    const signals = [
      inactivitySignal(workouts, since, now),
      missedThisWeekSignal(workouts, programs, now),
      frequencyDropSignal(workouts, now),
      programEndedSignal(programs, now),
    ].filter((signal): signal is WatchSignal => signal != null)
    if (signals.length === 0) continue
    signals.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])

    const email = relation.contact_email?.trim() || relation.invited_email?.trim() || null
    const actions: WatchAction[] = ['open_record']
    if (signals.some((signal) => signal.kind === 'program_ended')) actions.push('assign_program')
    if (email && signals.some((signal) => signal.kind !== 'program_ended')) actions.push('email')

    items.push({
      key: `client:${athleteId}`,
      kind: 'client',
      athleteId,
      label: relation.label,
      email,
      signals,
      severity: maxSeverity(signals),
      actions,
    })
  }

  return sortItems(items)
}

/** Lien `mailto:` de relance, prérédigé et modifiable par le coach. */
export function watchlistMailto(email: string, label: string): string {
  const firstName = label.includes('@') ? '' : ` ${label.split(/\s+/)[0]}`
  const subject = 'On fait le point ?'
  const body = `Bonjour${firstName},\n\nJe prends de tes nouvelles : comment se passent tes séances en ce moment ? Dis-moi si on doit adapter ton programme.\n\nÀ bientôt !`
  return `mailto:${email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

