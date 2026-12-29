import { classWatch } from '@/components/activity/formats/class/watch'
import { distanceWatch } from '@/components/activity/formats/distance/watch'
import { freeWatch } from '@/components/activity/formats/free/watch'
import { matchWatch } from '@/components/activity/formats/match/watch'
import { wodWatch } from '@/components/activity/formats/wod/watch'
import { useActivityStore } from '@/lib/activity/activity-store'
import { activeSeconds, activityStatus } from '@/lib/activity/session'
import type { ActivityDraft, ActivityFormat } from '@/lib/activity/types'
import {
  type ActivitySnapshot,
  type ActivityWatchCommand,
  buildActivitySnapshot,
  type WatchView,
} from '@/lib/wear/activity-snapshot'

export type WatchViewProps = { draft: ActivityDraft; /** Temps actif. */ seconds: number }
export type WatchActProps = WatchViewProps & {
  mark: (kind: string, value?: unknown) => void
  undoMark: (kind: string) => void
  finish: () => void
}

/** Un format au poignet. `act` revérifie tout : l'appui a pu partir d'un écran déjà dépassé. */
export type WatchFormat = {
  view: (props: WatchViewProps) => WatchView
  act: (id: string, props: WatchActProps) => void
}

/** Couleurs du thème éclaircies : l'écran de la montre est toujours noir. */
const FORMATS: Record<ActivityFormat, WatchFormat & { color: string }> = {
  distance: { ...distanceWatch, color: '#7FB2E5' },
  wod: { ...wodWatch, color: '#F2955E' },
  class: { ...classWatch, color: '#86C5A6' },
  match: { ...matchWatch, color: '#EC8F9B' },
  free: { ...freeWatch, color: '#D2CABC' },
}

const formatOf = (draft: ActivityDraft) => FORMATS[draft.format] ?? FORMATS.free

const secondsAt = (draft: ActivityDraft, now: number) =>
  activeSeconds(draft.events, Math.max(now, draft.events.at(-1)?.at ?? now))

export function activitySnapshot(draft: ActivityDraft, now: number): ActivitySnapshot {
  const { view, color } = formatOf(draft)
  return buildActivitySnapshot(draft, view({ draft, seconds: secondsAt(draft, now) }), color)
}

/** Appui sur la montre, rejoué à l'heure où il a eu lieu. Une autre séance ou une séance finie est ignorée. */
export function applyActivityCommand({ sessionId, action, at }: ActivityWatchCommand) {
  const { draft, replay, undoMark } = useActivityStore.getState()
  if (!draft || draft.clientId !== sessionId) return
  const status = activityStatus(draft.events)
  if (status === 'finished') return
  if (action === 'pause' || action === 'resume' || action === 'finish') return replay([{ type: action, at }])
  if (status === 'paused') return
  formatOf(draft).act(action, {
    draft,
    seconds: secondsAt(draft, at),
    mark: (kind, value) => replay([{ type: 'mark', at, kind, ...(value === undefined ? {} : { value }) }]),
    undoMark,
    finish: () => replay([{ type: 'finish', at }]),
  })
}
