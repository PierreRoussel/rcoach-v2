/** Calculs purs sur le journal d'une séance en direct. */
import type { ActivityDraft, ActivityEvent } from '@/lib/activity/types'

/** Même borne que la base (`moving_seconds`) et que la durée d'une séance. */
export const MAX_ACTIVITY_SECONDS = 86_400

export type ActivityStatus = 'running' | 'paused' | 'finished'

export function activityStatus(events: ActivityEvent[]): ActivityStatus {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const { type } = events[index]!
    if (type === 'finish') return 'finished'
    if (type === 'pause') return 'paused'
    if (type === 'resume' || type === 'start') return 'running'
  }
  return 'paused'
}

/** Temps actif à l'instant `now`, pauses déduites (ms). */
export function activeMs(events: ActivityEvent[], now: number): number {
  let total = 0
  let since: number | null = null
  for (const event of events) {
    if (event.at > now) break
    if (event.type === 'start' || event.type === 'resume') {
      since ??= event.at
    } else if (event.type === 'pause' || event.type === 'finish') {
      if (since !== null) total += event.at - since
      since = null
    }
  }
  if (since !== null) total += now - since
  return Math.max(0, total)
}

export function activeSeconds(events: ActivityEvent[], now: number): number {
  return Math.min(MAX_ACTIVITY_SECONDS, Math.floor(activeMs(events, now) / 1_000))
}

/** Secondes avant le départ. Une horloge reculée après coup ne relance pas le décompte. */
export function startsInSeconds(draft: Pick<ActivityDraft, 'events' | 'countdownSeconds'>, now: number): number {
  const left = Math.ceil((activityStartedAt(draft.events) - now) / 1_000)
  return left > 0 && left <= (draft.countdownSeconds ?? 0) ? left : 0
}

export type ActivityMark = {
  kind: string
  value: unknown
  /** Secondes actives depuis le début. */
  t: number
}

export function activityMarks(events: ActivityEvent[], kind?: string): ActivityMark[] {
  return events.flatMap((event) =>
    event.type === 'mark' && (kind === undefined || event.kind === kind)
      ? [{ kind: event.kind, value: event.value, t: activeSeconds(events, event.at) }]
      : [],
  )
}

/** Durées successives entre des repères : 90, 180, 300 → 90, 90, 120. */
export function splitDurations(marks: Pick<ActivityMark, 't'>[]): number[] {
  return marks.map((mark, index) => mark.t - (marks[index - 1]?.t ?? 0))
}

/** Ajoute un événement ; un geste qui n'a pas de sens dans l'état courant est ignoré. */
export function appendEvent(events: ActivityEvent[], event: ActivityEvent): ActivityEvent[] {
  const status = activityStatus(events)
  const allowed =
    event.type === 'finish'
      ? status !== 'finished'
      : event.type === 'resume'
        ? status === 'paused'
        : status === 'running'
  if (!allowed) return events
  // Horloge du téléphone reculée : le journal reste croissant.
  const at = Math.max(event.at, events.at(-1)?.at ?? event.at)
  return [...events, { ...event, at }]
}

export function removeLastMark(events: ActivityEvent[], kind: string): ActivityEvent[] {
  const last = events.filter((event) => event.type === 'mark' && event.kind === kind).at(-1)
  return last ? events.filter((event) => event !== last) : events
}

/** « Terminer » touché trop tôt : la séance repart en pause, sans compter l'attente. */
export function reopenEvents(events: ActivityEvent[]): ActivityEvent[] {
  const last = events.at(-1)
  if (last?.type !== 'finish') return events
  const before = events.slice(0, -1)
  return activityStatus(before) === 'running' ? [...before, { type: 'pause', at: last.at }] : before
}

export function activityStartedAt(events: ActivityEvent[]): number {
  return events[0]?.at ?? 0
}

export function activityEndedAt(events: ActivityEvent[]): number {
  return events.at(-1)?.at ?? 0
}

/** Brouillon relu sur l'appareil : écriture interrompue ou schéma inconnu → ignoré. */
export function isRestorableActivity(draft: unknown): draft is ActivityDraft {
  const value = draft as Partial<ActivityDraft> | null | undefined
  return Boolean(
    value?.clientId &&
      value.sportKey &&
      value.sportLabel &&
      value.format &&
      value.fields &&
      Array.isArray(value.events) &&
      value.events[0]?.type === 'start' &&
      value.events.every((event) => Number.isFinite(event.at)),
  )
}
