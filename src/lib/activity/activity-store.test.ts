import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/dexie', () => ({
  db: { activityDraft: { put: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) } },
}))
vi.mock('@/lib/workout/active-store', () => ({ getActiveDraftOwner: () => null }))

import { useActivityStore } from '@/lib/activity/activity-store'
import { readRecentSetup, rememberSetup } from '@/lib/activity/recent-setup'
import { activeSeconds, activityEndedAt, activityStatus } from '@/lib/activity/session'

const sport = { key: 'running', label: 'Course', format: 'distance' as const }
const store = () => useActivityStore.getState()
const events = () => store().draft!.events

describe('départ et fin', () => {
  beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
  afterEach(() => vi.useRealTimers())

  it('ignore les gestes avant le départ, puis compte depuis le départ', async () => {
    await store().start(sport, { mode: 'goal' }, 10)
    expect(store().draft).toMatchObject({ setup: { mode: 'goal' }, countdownSeconds: 10 })
    store().pause()
    store().mark('lap')
    expect(events()).toHaveLength(1)
    vi.advanceTimersByTime(12_000)
    store().mark('lap')
    expect(events()).toHaveLength(2)
    expect(activeSeconds(events(), Date.now())).toBe(2)
  })

  it('« Terminer » pendant le décompte donne une séance vide', async () => {
    await store().start(sport, undefined, 10)
    store().finish()
    expect(activityStatus(events())).toBe('finished')
    expect(activeSeconds(events(), activityEndedAt(events()))).toBe(0)
  })

  it('termine à l’heure prévue, sans jamais dépasser maintenant ni le dernier geste', async () => {
    const finishedAt = async (at?: number) => {
      vi.setSystemTime(0)
      await store().start(sport)
      vi.setSystemTime(300_000)
      store().mark('lap')
      vi.setSystemTime(900_000)
      store().finish(at)
      return activityEndedAt(events())
    }
    expect(await finishedAt(720_000)).toBe(720_000)
    expect(await finishedAt(5_000_000)).toBe(900_000)
    expect(await finishedAt(10_000)).toBe(300_000)
    expect(await finishedAt()).toBe(900_000)
  })
})

describe('dernier réglage', () => {
  it('se retrouve par sport et survit à un stockage abîmé', () => {
    const data = new Map<string, string>()
    const memory = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }
    rememberSetup('running', { mode: 'goal' }, memory)
    rememberSetup('rowing', { mode: 'free' }, memory)
    expect(readRecentSetup('running', memory)).toEqual({ mode: 'goal' })
    expect(readRecentSetup('swimming', memory)).toEqual({})
    data.forEach((_, key) => data.set(key, '[1'))
    expect(readRecentSetup('running', memory)).toEqual({})
  })
})
