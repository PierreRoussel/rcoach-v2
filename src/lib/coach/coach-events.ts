/**
 * Audit P1-12 — notifications in-app du coach (table coach_events, alimentée par
 * triggers SQL : acceptation d'invitation, fin de relation, séance réalisée).
 */
export type CoachEventKind = 'accepted' | 'relation_ended' | 'workout_completed'

export type CoachEvent = {
  id: string
  coach_id: string
  athlete_id: string | null
  kind: CoachEventKind
  workout_id: string | null
  created_at: string
  read_at: string | null
}

export const LIST_MY_COACH_EVENTS = `
  query ListMyCoachEvents {
    coach_events(
      where: { read_at: { _is_null: true } }
      order_by: { created_at: desc }
      limit: 200
    ) {
      id
      coach_id
      athlete_id
      kind
      workout_id
      created_at
      read_at
    }
  }
`

export const MARK_COACH_EVENTS_READ = `
  mutation MarkCoachEventsRead($athleteId: uuid!, $readAt: timestamptz!) {
    update_coach_events(
      where: { athlete_id: { _eq: $athleteId }, read_at: { _is_null: true } }
      _set: { read_at: $readAt }
    ) {
      affected_rows
    }
  }
`

/** Arrivées et départs récents, lus ou non : historique du fil d'actualité. */
export const LIST_COACH_RELATION_EVENTS = `
  query ListCoachRelationEvents($since: timestamptz!) {
    coach_events(
      where: { kind: { _in: ["accepted", "relation_ended"] }, created_at: { _gte: $since } }
      order_by: { created_at: desc }
      limit: 100
    ) {
      id
      coach_id
      athlete_id
      kind
      workout_id
      created_at
      read_at
    }
  }
`

/** `where` : événements visés (quelques identifiants, ou tous les non lus). */
export const MARK_COACH_EVENTS_READ_WHERE = `
  mutation MarkCoachEventsReadWhere($where: coach_events_bool_exp!, $readAt: timestamptz!) {
    update_coach_events(where: $where, _set: { read_at: $readAt }) {
      affected_rows
    }
  }
`

export type CoachEventSummary = {
  unread: number
  accepted: boolean
  ended: boolean
  workouts: number
}

/** Non lus regroupés par athlète. */
export function summarizeCoachEvents(events: CoachEvent[]) {
  const byAthlete = new Map<string, CoachEventSummary>()
  for (const event of events) {
    if (event.read_at || !event.athlete_id) continue
    const summary = byAthlete.get(event.athlete_id) ?? {
      unread: 0,
      accepted: false,
      ended: false,
      workouts: 0,
    }
    summary.unread += 1
    if (event.kind === 'accepted') summary.accepted = true
    if (event.kind === 'relation_ended') summary.ended = true
    if (event.kind === 'workout_completed') summary.workouts += 1
    byAthlete.set(event.athlete_id, summary)
  }
  return byAthlete
}

/** Libellé court du badge de la liste clients. */
export function coachEventBadgeLabel(summary: CoachEventSummary | undefined): string | null {
  if (!summary || summary.unread === 0) return null
  if (summary.ended) return 'A quitté le suivi'
  const parts: string[] = []
  if (summary.accepted) parts.push('Invitation acceptée')
  if (summary.workouts > 0) {
    parts.push(summary.workouts === 1 ? '1 nouvelle séance' : `${summary.workouts} nouvelles séances`)
  }
  return parts.join(' · ') || null
}
