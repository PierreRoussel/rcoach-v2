import { create } from 'zustand'

import {
  activityStatus,
  appendEvent,
  isRestorableActivity,
  removeLastMark,
  reopenEvents,
  startsInSeconds,
} from '@/lib/activity/session'
import type { Sport } from '@/lib/activity/sports'
import type { ActivityDraft, ActivityEvent, ActivityFields, ActivitySetup } from '@/lib/activity/types'
import { db } from '@/lib/db/dexie'
import { getActiveDraftOwner } from '@/lib/workout/active-store'

type ActivityState = {
  draft: ActivityDraft | null
  /** Dernière séance enregistrée ici : les autres séances disparues ont été abandonnées. */
  savedId: string | null
  /** `true` une fois le brouillon de l'appareil relu. */
  hydrated: boolean
  hydrate: () => Promise<void>
  start: (
    sport: Pick<Sport, 'key' | 'label' | 'format'>,
    setup?: ActivitySetup,
    countdownSeconds?: number,
  ) => Promise<void>
  pause: () => void
  resume: () => void
  mark: (kind: string, value?: unknown) => void
  undoMark: (kind: string) => void
  /** Gestes faits hors de l'app (notification, montre), avec leur heure réelle. */
  replay: (events: readonly ActivityEvent[]) => void
  /** À l'instant `at` (ms) s'il est donné, borné entre le dernier événement et maintenant. */
  finish: (at?: number) => void
  /** Revient de l'écran de fin à la séance, en pause. */
  reopen: () => void
  setFields: (fields: ActivityFields) => void
  setPerceivedEffort: (value: number | null) => void
  /** `saved` : la séance vient d'être enregistrée, elle n'est pas abandonnée. */
  discard: (saved?: boolean) => Promise<void>
}

/** Écritures en série : la dernière demandée est toujours la dernière écrite. */
let writes: Promise<unknown> = Promise.resolve()

function persist(draft: ActivityDraft | null): Promise<unknown> {
  writes = writes
    .then(async () => {
      if (draft) await db.activityDraft.put(draft)
      else await db.activityDraft.delete('current')
    })
    // Stockage plein ou mode privé : la séance continue en mémoire.
    .catch(() => undefined)
  return writes
}

export const useActivityStore = create<ActivityState>((set, get) => {
  function update(change: (draft: ActivityDraft) => Partial<ActivityDraft>) {
    const { draft } = get()
    if (!draft) return
    const next = { ...draft, ...change(draft) }
    set({ draft: next })
    void persist(next)
  }
  /** Avant le départ, seul « Terminer » agit. */
  const log = (event: ActivityEvent) =>
    update((draft) =>
      event.type !== 'finish' && startsInSeconds(draft, event.at) > 0
        ? {}
        : { events: appendEvent(draft.events, event) },
    )

  return {
    draft: null,
    savedId: null,
    hydrated: false,
    hydrate: async () => {
      const stored = await db.activityDraft.get('current').catch(() => undefined)
      // Une séance a pu démarrer pendant la lecture : ne pas l'écraser.
      if (!get().draft && stored) {
        const owner = getActiveDraftOwner()
        const foreign = Boolean(stored.userId && owner && stored.userId !== owner)
        if (foreign || !isRestorableActivity(stored)) await persist(null)
        else set({ draft: stored })
      }
      set({ hydrated: true })
    },
    start: async (sport, setup, countdownSeconds = 0) => {
      const draft: ActivityDraft = {
        id: 'current',
        userId: getActiveDraftOwner() ?? undefined,
        clientId: crypto.randomUUID(),
        sportKey: sport.key,
        sportLabel: sport.label,
        format: sport.format,
        events: [{ type: 'start', at: Date.now() + countdownSeconds * 1_000 }],
        ...(setup ? { setup } : {}),
        ...(countdownSeconds > 0 ? { countdownSeconds } : {}),
        fields: {},
        perceivedEffort: null,
      }
      set({ draft, hydrated: true })
      await persist(draft)
    },
    pause: () => log({ type: 'pause', at: Date.now() }),
    resume: () => log({ type: 'resume', at: Date.now() }),
    mark: (kind, value) =>
      log({ type: 'mark', at: Date.now(), kind, ...(value === undefined ? {} : { value }) }),
    undoMark: (kind) => update((draft) => ({ events: removeLastMark(draft.events, kind) })),
    replay: (events) => events.forEach((event) => log({ ...event, at: Math.min(event.at, Date.now()) })),
    finish: (at = Infinity) => log({ type: 'finish', at: Math.min(at, Date.now()) }),
    reopen: () => update((draft) => ({ events: reopenEvents(draft.events) })),
    setFields: (fields) => update((draft) => ({ fields: { ...draft.fields, ...fields } })),
    setPerceivedEffort: (perceivedEffort) => update(() => ({ perceivedEffort })),
    discard: async (saved = false) => {
      set(({ draft }) => ({ draft: null, savedId: saved ? (draft?.clientId ?? null) : null }))
      await persist(null)
    },
  }
})

export function useActivityStatus() {
  return useActivityStore((state) => (state.draft ? activityStatus(state.draft.events) : null))
}
