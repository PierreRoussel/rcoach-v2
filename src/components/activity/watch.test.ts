import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/dexie', () => ({ db: { activityDraft: { put: vi.fn(), delete: vi.fn(), get: vi.fn() } } }))

import { draftTaps } from '@/components/activity/formats/match/logic'
import { activitySnapshot, applyActivityCommand } from '@/components/activity/watch'
import { useActivityStore } from '@/lib/activity/activity-store'
import { activityMarks, activityStatus } from '@/lib/activity/session'
import { findSport } from '@/lib/activity/sports'
import type { ActivityDraft, ActivitySetup } from '@/lib/activity/types'
import { activityAnchor, decodeActivityCommands, encodeActivitySnapshot } from '@/lib/wear/activity-snapshot'

const START = 1_800_000_000_000
const at = (seconds: number) => START + seconds * 1_000

async function begin(sportKey: string, setup?: ActivitySetup, countdown = 0) {
  vi.setSystemTime(START)
  await useActivityStore.getState().start(findSport(sportKey), setup, countdown)
}
const draft = () => useActivityStore.getState().draft!
/** Appui au poignet à `seconds`, traité par le téléphone à `handled`. */
function press(action: string, seconds: number, handled = seconds) {
  vi.setSystemTime(at(handled))
  applyActivityCommand({ sessionId: draft().clientId, action, at: at(seconds) })
}
const shown = (seconds: number) => activitySnapshot(draft(), at(seconds))
const labels = (seconds: number) => shown(seconds).actions.map(({ label }) => label)

beforeEach(() => {
  vi.useFakeTimers()
  useActivityStore.setState({ draft: null })
})

describe('séance de sport à la montre', () => {
  it('chrono : la montre le fait avancer seule, donc rien ne change d’une seconde à l’autre', async () => {
    await begin('running')
    expect(shown(5)).toEqual(shown(90))
    press('pause', 60)
    expect(activityAnchor(draft().events)).toEqual({ runningSinceMs: null, elapsedMs: 60_000 })
    press('resume', 100)
    expect(shown(110)).toMatchObject({ runningSinceMs: at(100), elapsedMs: 60_000, finished: false })
    press('finish', 130)
    expect(shown(200)).toMatchObject({ elapsedMs: 90_000, runningSinceMs: null, finished: true, actions: [] })
  })

  it('téléphone endormi : chaque appui compte à son heure, jamais dans le futur', async () => {
    await begin('running', { mode: 'free', lapM: 1_000 })
    press('lap', 300, 900)
    press('lap', 590, 900)
    press('lap', 5_000, 900)
    expect(activityMarks(draft().events).map(({ t }) => t)).toEqual([300, 590, 900])
    expect(shown(900)).toMatchObject({ value: '3 km', detail: 'Tour 3 en 5:10' })
    press('lap', 901)
    expect(activityMarks(draft().events)).toHaveLength(3)
    press('undo', 905)
    expect(activityMarks(draft().events)).toHaveLength(2)
  })

  it('ignore une autre séance, une séance finie, en pause ou pas encore partie', async () => {
    await begin('padel')
    applyActivityCommand({ sessionId: 'autre', action: 'us:1', at: at(5) })
    press('pause', 10)
    press('us:1', 12)
    press('finish', 20)
    press('resume', 30)
    expect(draftTaps(draft())).toEqual([])
    expect(activityStatus(draft().events)).toBe('finished')
    await begin('boxing', { kind: 'rounds', work: 60, rest: 30, count: 2 }, 10)
    press('skip', 4)
    expect(activityMarks(draft().events)).toEqual([])
  })

  it('distance : fractionné et objectif de durée', async () => {
    await begin('running', { mode: 'intervals', warm: 0, reps: 2, workKind: 'time', workS: 30, rest: 20, cool: 0 })
    expect(shown(3)).toMatchObject({ label: 'Vite 1 sur 2', countdownEndMs: 30_000 })
    expect(shown(29)).toEqual(shown(3))
    press('step', 12)
    expect(shown(15)).toMatchObject({ label: 'Récup', countdownEndMs: 32_000 })
    expect(shown(200)).toMatchObject({ label: 'Fractionné terminé', countdownEndMs: null })
    await begin('running', { mode: 'goal', goalKind: 'duration', goalS: 600 })
    expect(shown(10).countdownEndMs).toBe(600_000)
    expect(shown(601).countdownEndMs).toBeNull()
  })

  it('WOD : tours, dernier tour qui termine, Tabata', async () => {
    await begin('crossfit', { type: 'fortime', rounds: 2 })
    expect(shown(1).label).toBe('Tour 1 sur 2')
    press('round', 60)
    press('round', 61)
    expect(labels(62)).toEqual(['Fini !', 'Annuler le tour'])
    press('round', 120, 400)
    expect(activityStatus(draft().events)).toBe('finished')
    expect(shown(400).elapsedMs).toBe(120_000)
    await begin('hiit', { type: 'tabata', work: 20, rest: 10, sets: 8 })
    expect(shown(5)).toMatchObject({ label: 'Effort 1 sur 8', countdownEndMs: 20_000 })
    expect(shown(35)).toMatchObject({ label: 'Effort 2 sur 8', countdownEndMs: 50_000 })
    expect(shown(25)).toMatchObject({ label: 'Repos 1 sur 8', countdownEndMs: 30_000 })
  })

  it('match : jeux, points par valeur, rounds', async () => {
    await begin('padel')
    press('us:1', 10)
    press('them:1', 20)
    press('us:1', 30)
    expect(shown(31)).toMatchObject({ value: '2 - 1' })
    press('undo', 35)
    expect(shown(36)).toMatchObject({ value: '1 - 1' })
    await begin('basketball')
    press('us:3', 10)
    press('us:9', 12)
    expect(shown(13)).toMatchObject({ value: '3 - 0' })
    expect(labels(13)).toContain('Eux +2')
    await begin('football')
    press('them:1', 10)
    expect(draftTaps(draft())).toMatchObject([{ side: 'them', value: 1 }])
    await begin('boxing', { kind: 'rounds', work: 60, rest: 30, count: 2 })
    expect(shown(3)).toMatchObject({ label: 'Round 1 sur 2', countdownEndMs: 60_000 })
    press('skip', 40)
    expect(shown(41)).toMatchObject({ label: 'Repos', countdownEndMs: 70_000 })
    press('extra', 45)
    expect(shown(500).actions).toEqual([{ id: 'extra', label: 'Encore un round' }])
  })

  it('cours et format libre', async () => {
    await begin('yoga')
    press('moment', 30)
    expect(shown(31).label).toBe('1 moment marqué')
    await begin('climbing')
    press('top', 30)
    press('fail', 60)
    expect(shown(61)).toMatchObject({ value: '1', detail: 'Bloc 5' })
    await begin('golf')
    press('hole', 5)
    press('stroke', 10)
    press('hole', 20)
    expect(shown(21)).toMatchObject({ value: '0', label: 'Trou 2' })
    press('undo', 22)
    expect(shown(23)).toMatchObject({ value: '1', label: 'Trou 1' })
    await begin('surfing')
    press('count', 5)
    expect(shown(6)).toMatchObject({ value: '1', label: 'vague' })
    await begin('horse_riding')
    expect(shown(6)).toMatchObject({ value: null, actions: [] })
  })

  it('une ancienne montre reste au repos, une file abîmée est ignorée', async () => {
    await begin('running')
    expect(JSON.parse(encodeActivitySnapshot(shown(1)))).toMatchObject({ sessionId: null, activity: { title: 'Course' } })
    expect(decodeActivityCommands('x')).toEqual([])
    expect(decodeActivityCommands('[null,{"action":"lap"},{"sessionId":"s","action":"lap","at":1}]')).toHaveLength(1)
  })
})

describe('course en GPS au poignet', () => {
  const draft = {
    id: 'current', clientId: 'gps', sportKey: 'running', sportLabel: 'Course', format: 'distance',
    events: [{ type: 'start', at: 0 }], setup: { mode: 'free', gps: true },
    fields: { gps: { m: 2_384, laps: [300, 290], gapM: 0, at: 0 } }, perceivedEffort: null,
  } as ActivityDraft

  it('montre distance, allure et dernier kilomètre, sans bouton « Tour »', () => {
    expect(activitySnapshot(draft, 700_000)).toMatchObject({
      value: '2,35 km', label: '4:55 /km', detail: 'Km 2 en 4:50', actions: [],
    })
  })
})
