import { create } from 'zustand'

import {
  activityStatus,
  appendEvent,
  isRestorableActivity,
  removeLastMark,
  reopenEvents,
} from '@/lib/activity/session'
import type { Sport } from '@/lib/activity/sports'
import type { ActivityDraft, ActivityFields } from '@/lib/activity/types'
import { db } from '@/lib/db/dexie'
import { getActiveDraftOwner } from '@/lib/workout/active-store'

type ActivityState = {
  draft: ActivityDraft | null
  /** `true` une fois le brouillon de l'appareil relu. */
  hydrated: boolean
  hydrate: () => Promise<void>
  start: (sport: Pick<Sport, 'key' | 'label' | 'format'>, setup?: Record<string, unknown>) => Promise<void>
  pause: () => void
  resume: () => void
  mark: (kind: string, value?: unknown) => void
  undoMark: (kind: string) => void
  finish: () => void
  /** Revient de l'écran de fin à la séance, en pause. */
  reopen: () => void
  setFields: (fields: ActivityFields) => void
  setPerceivedEffort: (value: number | null) => void
  discard: () => Promise<void>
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
  const log = (type: 'pause' | 'resume' | 'finish') =>
    update((draft) => ({ events: appendEvent(draft.events, { type, at: Date.now() }) }))

  return {
    draft: null,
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
    start: async (sport, setup) => {
      const draft: ActivityDraft = {
        id: 'current',
        userId: getActiveDraftOwner() ?? undefined,
        clientId: crypto.randomUUID(),
        sportKey: sport.key,
        sportLabel: sport.label,
        format: sport.format,
        events: [{ type: 'start', at: Date.now() }],
        ...(setup ? { setup } : {}),
        fields: {},
        perceivedEffort: null,
      }
      set({ draft, hydrated: true })
      await persist(draft)
    },
    pause: () => log('pause'),
    resume: () => log('resume'),
    mark: (kind, value) =>
      update((draft) => ({
        events: appendEvent(draft.events, {
          type: 'mark',
          at: Date.now(),
          kind,
          ...(value === undefined ? {} : { value }),
        }),
      })),
    undoMark: (kind) => update((draft) => ({ events: removeLastMark(draft.events, kind) })),
    finish: () => log('finish'),
    reopen: () => update((draft) => ({ events: reopenEvents(draft.events) })),
    setFields: (fields) => update((draft) => ({ fields: { ...draft.fields, ...fields } })),
    setPerceivedEffort: (perceivedEffort) => update(() => ({ perceivedEffort })),
    discard: async () => {
      set({ draft: null })
      await persist(null)
    },
  }
})

export function useActivityStatus() {
  return useActivityStore((state) => (state.draft ? activityStatus(state.draft.events) : null))
}
