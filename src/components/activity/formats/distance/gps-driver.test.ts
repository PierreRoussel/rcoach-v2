import type { ActivityTrackerPlugin } from '@rcoach/capacitor-activity-tracker'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createGpsDriver, nativeEvents, trackerConfig } from '@/components/activity/formats/distance/gps-driver'
import { buildDistanceResult, draftLaps } from '@/components/activity/formats/distance/logic'
import { useActivityStore } from '@/lib/activity/activity-store'
import { useGpsStore } from '@/lib/activity/gps/store'
import { activityMarks, activityStatus } from '@/lib/activity/session'

vi.mock('@/lib/db/dexie', () => ({
  db: { activityDraft: { get: vi.fn(async () => undefined), put: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) } },
}))

const DEGREE = 1 / 111_195.08
const T0 = Date.UTC(2026, 11, 30, 8)
const running = { key: 'running', label: 'Course', format: 'distance' as const }

function fakePlugin() {
  let text = ''
  const calls: string[] = []
  const log = (name: string) =>
    vi.fn(async (options?: unknown) => {
      calls.push(name)
      return options as never
    })
  const plugin = {
    start: log('start'),
    stop: log('stop'),
    setPaused: log('setPaused'),
    setStep: log('setStep'),
    remove: log('remove'),
    read: vi.fn(async ({ from }: { from: number }) => ({ text: text.slice(from), next: text.length })),
  }
  const write = (...lines: string[]) => {
    text += lines.map((line) => `${line}\n`).join('')
  }
  const move = (from: number, to: number, speed = 4) => {
    for (let t = from; t <= to; t += 1) write(`F,${T0 + t * 1_000},${48 + t * speed * DEGREE},2,5`)
  }
  return { plugin: plugin as unknown as ActivityTrackerPlugin, spies: plugin, calls, write, move }
}

const draft = () => useActivityStore.getState().draft!

describe('lien entre la séance et le GPS', () => {
  let unsubscribe = () => {}

  function connect(plugin: ActivityTrackerPlugin) {
    const driver = createGpsDriver(plugin)
    unsubscribe = useActivityStore.subscribe(driver.sync)
    driver.sync()
    return driver
  }
  const read = async (driver: ReturnType<typeof createGpsDriver>) => {
    driver.schedulePull()
    await driver.idle()
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: T0 })
    useActivityStore.setState({ draft: null, savedId: null })
    useGpsStore.setState({ track: null, revision: 0, failed: false })
  })
  afterEach(() => {
    unsubscribe()
    vi.useRealTimers()
  })

  it('ne touche à rien sans GPS', async () => {
    const fake = fakePlugin()
    const driver = connect(fake.plugin)
    await useActivityStore.getState().start(running, { mode: 'free', gps: false })
    await driver.idle()
    expect(fake.calls).toEqual([])
    expect(fake.spies.read).not.toHaveBeenCalled()
  })

  it('compte la distance et les kilomètres, puis les enregistre sans position', async () => {
    const fake = fakePlugin()
    const driver = connect(fake.plugin)
    await useActivityStore.getState().start(running, { mode: 'free', gps: true })
    fake.write(`R,${T0}`)
    fake.move(0, 600)
    vi.setSystemTime(T0 + 600_000)
    await read(driver)
    expect(draftLaps(draft())).toEqual({ laps: [250, 250], lapM: 1_000, meters: expect.closeTo(2_400, -1) })

    useActivityStore.getState().finish()
    await driver.idle()
    expect(fake.calls).toEqual(['start', 'setPaused', 'stop'])
    const result = buildDistanceResult({ draft: draft(), fields: draft().fields, sportKey: 'running' })
    expect(result.details).toEqual({ v: 2, laps: [250, 250], lapM: 1_000, source: 'gps', track: draft().clientId })
    // Aucune coordonnée dans ce qui part en base.
    expect(JSON.stringify([result, draft().fields])).not.toMatch(/48\.|lat|lng/)
  })

  it('rejoue la pause de la notification à son heure, une seule fois', async () => {
    const fake = fakePlugin()
    const driver = connect(fake.plugin)
    await useActivityStore.getState().start(running, { mode: 'free', gps: true })
    fake.write(`R,${T0}`, `P,${T0 + 60_000},n`, `R,${T0 + 90_000},n`, `P,${T0 + 120_000},n`)
    vi.setSystemTime(T0 + 300_000)
    await read(driver)
    expect(activityStatus(draft().events)).toBe('paused')
    expect(draft().events.map(({ at }) => (at - T0) / 1_000)).toEqual([0, 60, 90, 120])
    await read(driver)
    expect(draft().events).toHaveLength(4)
  })

  it('termine les étapes en mètres et prévient le téléphone d’une étape passée à la main', async () => {
    const fake = fakePlugin()
    const driver = connect(fake.plugin)
    const setup = { mode: 'intervals', warm: 0, cool: 0, reps: 3, workKind: 'distance', workM: 400, rest: 60, gps: true }
    await useActivityStore.getState().start(running, setup)
    expect(trackerConfig(draft()).steps).toEqual([
      { name: 'Vite 1 sur 3', meters: 400 },
      { name: 'Récup', seconds: 60 },
      { name: 'Vite 2 sur 3', meters: 400 },
      { name: 'Récup', seconds: 60 },
      { name: 'Vite 3 sur 3', meters: 400 },
    ])
    fake.write(`R,${T0}`, `E,${T0 + 100_000}`)
    vi.setSystemTime(T0 + 110_000)
    await read(driver)
    expect(activityMarks(draft().events, 'step').map(({ t }) => t)).toEqual([100])
    expect(fake.calls).not.toContain('setStep')
    useActivityStore.getState().mark('step')
    await driver.idle()
    expect(fake.spies.setStep).toHaveBeenCalledWith({ index: 2, startedAt: 110 })
  })

  it('efface le tracé d’une séance abandonnée, garde celui d’une séance enregistrée', async () => {
    const fake = fakePlugin()
    const driver = connect(fake.plugin)
    await useActivityStore.getState().start(running, { gps: true })
    const first = draft().clientId
    await useActivityStore.getState().discard()
    await driver.idle()
    expect(fake.spies.remove).toHaveBeenCalledWith({ sessionId: first })

    fake.spies.remove.mockClear()
    await useActivityStore.getState().start(running, { gps: true })
    useActivityStore.getState().finish()
    await useActivityStore.getState().discard(true)
    await driver.idle()
    expect(fake.spies.remove).not.toHaveBeenCalled()
  })

  it('continue sans GPS en gardant les mètres déjà faits, et reprend après l’écran de fin', async () => {
    const fake = fakePlugin()
    const driver = connect(fake.plugin)
    await useActivityStore.getState().start(running, { gps: true })
    fake.write(`R,${T0}`)
    fake.move(0, 100)
    vi.setSystemTime(T0 + 100_000)
    await read(driver)
    useActivityStore.getState().finish()
    useActivityStore.getState().reopen()
    await driver.idle()
    expect(fake.calls.at(-1)).toBe('start')
    expect(fake.spies.start).toHaveBeenLastCalledWith(expect.objectContaining({ paused: true }))

    useActivityStore.getState().setFields({ gpsOff: true })
    await driver.idle()
    expect(fake.calls.at(-1)).toBe('stop')
    expect(draftLaps(draft()).meters).toBeCloseTo(400, -1)
  })

  it('signale un départ refusé sans arrêter la séance', async () => {
    const fake = fakePlugin()
    fake.spies.start.mockRejectedValueOnce(new Error('SecurityException'))
    const driver = connect(fake.plugin)
    await useActivityStore.getState().start(running, { gps: true })
    await driver.idle()
    expect(useGpsStore.getState().failed).toBe(true)
    expect(activityStatus(draft().events)).toBe('running')
  })

  it('ignore les gestes déjà connus de l’app', () => {
    expect(nativeEvents(['P,10', 'P,20,n', 'E,30', 'F,40,48,2,5', '', 'E,x'], 20)).toEqual([{ type: 'mark', kind: 'step', at: 30 }])
  })
})
