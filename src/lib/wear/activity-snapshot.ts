import { activityStatus } from '@/lib/activity/session'
import type { ActivityDraft, ActivityEvent } from '@/lib/activity/types'
import { buildIdleWorkoutSnapshot } from '@/lib/wear/workout-sync-protocol'

export type WatchAction = { id: string; label: string }

/** Ce qu'un format montre au poignet, en plus du chrono. Aucun texte ne doit changer à chaque seconde. */
export type WatchView = {
  /** Le grand chiffre : score, tours, distance. */
  value?: string
  label?: string
  detail?: string
  /** Temps actif (s) où finit le décompte en cours : il remplace alors le chrono. */
  countdownEnd?: number
  actions: WatchAction[]
}

/** Séance de sport envoyée à la montre. La lit aussi le code natif : ne renommer aucun champ. */
export type ActivitySnapshot = {
  sessionId: string
  title: string
  color: string
  /** Temps actif = `elapsedMs` + (maintenant − `runningSinceMs`). `null` : en pause ou finie. */
  runningSinceMs: number | null
  elapsedMs: number
  countdownEndMs: number | null
  finished: boolean
  value: string | null
  label: string | null
  detail: string | null
  actions: WatchAction[]
}

export type ActivityWatchCommand = { sessionId: string; action: string; at: number }

/** Départ de la période en cours et temps actif avant elle : la montre fait avancer le chrono seule. */
export function activityAnchor(events: readonly ActivityEvent[]): Pick<ActivitySnapshot, 'runningSinceMs' | 'elapsedMs'> {
  let elapsedMs = 0
  let since: number | null = null
  for (const { type, at } of events) {
    if (type === 'start' || type === 'resume') since ??= at
    else if (type !== 'mark') {
      // Terminée pendant le compte à rebours : rien à compter.
      if (since !== null) elapsedMs += Math.max(0, at - since)
      since = null
    }
  }
  return { runningSinceMs: since, elapsedMs }
}

export function buildActivitySnapshot(draft: ActivityDraft, view: WatchView, color: string): ActivitySnapshot {
  const finished = activityStatus(draft.events) === 'finished'
  return {
    sessionId: draft.clientId,
    title: draft.sportLabel,
    color,
    ...activityAnchor(draft.events),
    countdownEndMs: finished || view.countdownEnd === undefined ? null : view.countdownEnd * 1_000,
    finished,
    value: view.value ?? null,
    label: view.label ?? null,
    detail: view.detail ?? null,
    actions: finished ? [] : view.actions,
  }
}

/** `sessionId: null` au premier niveau : une ancienne app montre, qui ignore `activity`, reste au repos. */
export function encodeActivitySnapshot(activity: ActivitySnapshot | null): string {
  return JSON.stringify({ ...buildIdleWorkoutSnapshot(), activity })
}

/** File relue du téléphone : ce qui est illisible est ignoré. */
export function decodeActivityCommands(json: string): ActivityWatchCommand[] {
  let list: unknown
  try {
    list = JSON.parse(json)
  } catch {
    return []
  }
  if (!Array.isArray(list)) return []
  return list.filter((item): item is ActivityWatchCommand => {
    const command = item as Partial<ActivityWatchCommand> | null
    return typeof command?.sessionId === 'string' && typeof command.action === 'string' && Number.isFinite(command.at)
  })
}
