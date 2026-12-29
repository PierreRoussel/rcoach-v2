import { describe, expect, it } from 'vitest'

import {
  buildWodResult, compareWod, instantAt, ROUND, scoreHeadline, stopPoints, wodFieldsError, wodScore, wodSummary,
} from '@/components/activity/formats/wod/logic'
import {
  defaultPlan, endSeconds, intervalPhase, isStepped, parseReps, plannedRounds, readPlan, targetMarks, type WodMove, type WodPlan,
} from '@/components/activity/formats/wod/plan'
import type { ActivityDraft, ActivityFields, ActivityView } from '@/lib/activity/types'

const move = (name: string, reps: number[], kg: number | null = null): WodMove => ({ name, reps, unit: 'reps', kg })
const plan = (change: Partial<WodPlan>): WodPlan => readPlan({ ...defaultPlan('crossfit'), ...change })
const cindy = [move('Tractions', [5]), move('Pompes', [10]), move('Squats', [15])]

function done(setup: WodPlan, marks: number[], end: number, fields: ActivityFields = {}): ActivityView {
  const draft: ActivityDraft = {
    id: 'current', clientId: 'c', sportKey: 'crossfit', sportLabel: 'CrossFit', format: 'wod', setup, fields, perceivedEffort: null,
    events: [
      { type: 'start', at: 0 },
      ...marks.map((t) => ({ type: 'mark' as const, at: t * 1_000, kind: ROUND })),
      { type: 'finish', at: end * 1_000 },
    ],
  }
  const { details } = buildWodResult({ draft, fields })
  return { sport_key: 'crossfit', format: 'wod', distance_m: null, moving_seconds: end, details: JSON.parse(JSON.stringify(details)) }
}
const sevenRounds = [88, 180, 275, 374, 478, 579, 677]

describe('réglage', () => {
  it('lit les reps fixes et dégressives', () => {
    expect(parseReps('10')).toEqual([10])
    expect(parseReps('21 - 15-9')).toEqual([21, 15, 9])
    expect(parseReps('')).toEqual([])
    expect([parseReps('dix'), parseReps('10-'), parseReps('-5'), parseReps('0')]).toEqual([null, null, null, null])
    expect(plannedRounds(plan({ type: 'fortime', rounds: 5, moves: [move('Thrusters', [21, 15, 9])] }))).toBe(3)
  })
  it('répare un réglage abîmé', () => {
    expect(readPlan(null).type).toBe('free')
    expect(readPlan({ type: 'amrap', minutes: 9_999, moves: [null, { name: 'Squats', reps: ['x', 5] }] })).toMatchObject({
      type: 'amrap', minutes: 90, moves: [{ name: 'Squats', reps: [5], unit: 'reps', kg: null }],
    })
  })
  it('Hyrox : seize étapes validées une à une', () => {
    const hyrox = defaultPlan('hyrox')
    expect(isStepped(hyrox)).toBe(true)
    expect(targetMarks(hyrox)).toBe(16)
    expect(hyrox.moves.filter(({ name }) => name === 'Course')).toHaveLength(8)
  })
})

describe('chronos', () => {
  it('enchaîne effort et repos, sans dernier repos', () => {
    const tabata = plan({ type: 'tabata' })
    expect(endSeconds(tabata)).toBe(230)
    expect(intervalPhase(tabata, 0)).toEqual({ index: 0, work: true, left: 20 })
    expect(intervalPhase(tabata, 20)).toEqual({ index: 0, work: false, left: 10 })
    expect(intervalPhase(tabata, 30)).toEqual({ index: 1, work: true, left: 20 })
    expect(intervalPhase(tabata, 229)).toEqual({ index: 7, work: true, left: 1 })
    expect(intervalPhase(plan({ type: 'tabata', rest: 0 }), 20)).toEqual({ index: 1, work: true, left: 20 })
  })
  it('place la fin à l’heure exacte, pauses comprises', () => {
    expect(instantAt([{ type: 'start', at: 1_000 }], 720)).toBe(721_000)
    expect(
      instantAt([{ type: 'start', at: 0 }, { type: 'pause', at: 60_000 }, { type: 'resume', at: 100_000 }], 90),
    ).toBe(130_000)
    expect(instantAt([{ type: 'start', at: 0 }, { type: 'pause', at: 5_000 }], 90)).toBeNull()
  })
})

describe('score', () => {
  it('AMRAP : 7 tours et 12 reps font 222 reps', () => {
    const activity = done(plan({ moves: cindy }), sevenRounds, 720, { extra: '12' })
    expect(wodScore(activity)).toMatchObject({ done: 7, extra: 12, reps: 222, capped: false })
    expect(wodSummary(activity)).toBe('AMRAP 12 min : 7 tours + 12')
    expect(scoreHeadline(wodScore(activity))).toEqual({ value: '7', label: 'tours + 12' })
    expect(stopPoints(plan({ moves: cindy }), 7)).toEqual([
      { reps: 0, after: null }, { reps: 5, after: 'Tractions' }, { reps: 15, after: 'Pompes' },
    ])
  })
  it('For time : le temps si c’est fini, les tours si la limite tombe', () => {
    const fran = plan({ type: 'fortime', cap: 10, moves: [move('Thrusters', [21, 15, 9], 40), move('Tractions', [21, 15, 9])] })
    const finished = done(fran, [200, 350, 442], 442)
    expect(wodScore(finished)).toMatchObject({ finished: true, reps: 90, capped: false })
    expect(wodSummary(finished)).toBe('3 tours for time : 7:22')
    const capped = done(fran, [250, 500], 600, { extra: 9 })
    expect(wodScore(capped)).toMatchObject({ finished: false, capped: true, reps: 81 })
    expect(wodSummary(capped)).toBe('3 tours for time : 2 tours + 9')
  })
  it('Tabata : le plus faible intervalle', () => {
    const activity = done(plan({ type: 'tabata', sets: 3 }), [], 80, { reps: ['12', '10', '9'] })
    expect(wodSummary(activity)).toBe('Tabata : 9 reps au plus faible')
    expect(wodSummary(done(plan({ type: 'tabata' }), [], 230))).toBe('Tabata : 8 intervalles')
    expect(wodSummary(done(plan({ type: 'tabata' }), [], 45))).toBe('Tabata : 1 intervalle')
  })
  it('relit les séances de la première version', () => {
    const old: ActivityView = { sport_key: 'crossfit', format: 'wod', distance_m: null, moving_seconds: 720, details: { v: 1, rounds: [90, 100] } }
    expect(wodSummary(old)).toBe('2 tours en 12 min')
  })
  it('déjà faite : nom, tours et reps', () => {
    const activity: ActivityView = {
      sport_key: 'crossfit', format: 'wod', distance_m: null, moving_seconds: 1_200,
      details: buildWodResult({ fields: { name: ' Cindy ', rounds: '15', extra: '4' } }).details,
    }
    expect(wodSummary(activity)).toBe('Cindy : 15 tours + 4 en 20 min')
    expect(wodFieldsError({ rounds: 'cinq' })).toMatch(/entier/)
    expect(wodFieldsError({ rounds: '', extra: '3' })).toBeNull()
  })
})

describe('comparaison', () => {
  const amrap = plan({ moves: cindy })
  const now = done(amrap, sevenRounds, 720, { extra: 12 })
  it('ne compare que le même WOD, dans la même version', () => {
    const renamed = plan({ moves: [move('tractions ', [5]), move('POMPES', [10]), move('Squats', [15])] })
    const before = done(renamed, sevenRounds.slice(0, 6), 720, { extra: 20 })
    const other = done(plan({ minutes: 20, moves: cindy }), sevenRounds, 1_200)
    expect(compareWod(now, [other, before])).toMatchObject({ title: '22 reps de plus que la dernière fois', best: true })
    expect(compareWod(now, [other])).toBeNull()
    expect(compareWod(now, [done(amrap, sevenRounds, 720, { extra: 1, scaled: true })])).toBeNull()
    expect(compareWod(done(plan({}), sevenRounds, 720), [done(plan({}), sevenRounds, 720)])).toBeNull()
  })
  it('annonce un record seulement s’il bat toutes les fois', () => {
    const better = done(amrap, [...sevenRounds, 700], 720)
    const worse = done(amrap, sevenRounds.slice(0, 5), 720)
    expect(compareWod(now, [worse, better])?.best).toBe(false)
  })
  it('For time : moins de temps, et fini bat la limite', () => {
    const timed = plan({ type: 'fortime', rounds: 2, cap: 10, moves: cindy })
    expect(compareWod(done(timed, [200, 400], 400), [done(timed, [200, 437], 437)])?.title).toBe('37 s de moins que la dernière fois')
    expect(compareWod(done(timed, [200, 400], 400), [done(timed, [200], 600)])?.title).toBe('Cette fois, tu l’as fini')
  })
})
