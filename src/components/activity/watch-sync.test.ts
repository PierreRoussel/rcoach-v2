import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const bridge = vi.hoisted(() => ({ published: [] as string[], queue: [] as unknown[], fail: false, notify: () => {} }))
vi.mock('@/lib/db/dexie', () => ({ db: { activityDraft: { put: vi.fn(), delete: vi.fn(), get: vi.fn() } } }))
vi.mock('@/lib/wear/wear-bridge', () => ({
  publishSnapshotJson: async (json: string) => {
    if (bridge.fail) throw new Error('Data Layer indisponible')
    bridge.published.push(json)
  },
  drainActivityCommands: async () => JSON.stringify(bridge.queue.splice(0)),
  subscribeToActivityCommands: async (handler: () => void) => {
    bridge.notify = handler
    return () => undefined
  },
  launchWearWorkoutApp: async () => undefined,
}))

import { startActivityWatchSync } from '@/components/activity/watch-sync'
import { useActivityStore } from '@/lib/activity/activity-store'
import { findSport } from '@/lib/activity/sports'

const last = () => JSON.parse(bridge.published.at(-1)!).activity
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('document', new EventTarget())
  Object.assign(bridge, { published: [], queue: [], fail: false })
  await useActivityStore.getState().start(findSport('padel'))
})
afterEach(() => vi.unstubAllGlobals())

it('envoie la séance une fois, rejoue les appuis, puis rend la montre au repos', async () => {
  const stop = startActivityWatchSync()
  await wait(10_000)
  expect(bridge.published).toHaveLength(1)
  const { sessionId } = last()

  bridge.queue.push({ sessionId, action: 'us:1', at: Date.now() - 2_000 })
  bridge.notify()
  await wait(1_000)
  expect(last().value).toBe('1 - 0')

  // Appui sans effet : la montre reçoit quand même une réponse.
  const count = bridge.published.length
  bridge.queue.push({ sessionId: 'autre', action: 'us:1', at: Date.now() })
  bridge.notify()
  await wait(1_000)
  expect(bridge.published).toHaveLength(count + 1)
  expect(last().value).toBe('1 - 0')

  await useActivityStore.getState().discard()
  stop()
  await wait(0)
  expect(last()).toBeNull()
  await wait(5_000)
  expect(last()).toBeNull()
})

it('envoi raté : réessaie plus tard, sans insister chaque seconde', async () => {
  bridge.fail = true
  const stop = startActivityWatchSync()
  await wait(3_000)
  bridge.fail = false
  await wait(3_000)
  expect(bridge.published).toHaveLength(0)
  await wait(8_000)
  expect(bridge.published).toHaveLength(1)
  stop()
})
