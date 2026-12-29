import { describe, expect, it } from 'vitest'

import { distanceFormat } from '@/components/activity/formats/distance'
import { bestEffort, comparable, compareRates, longestNote, regularity, sessionEfforts } from '@/components/activity/formats/distance/insights'
import {
  buildDistanceResult,
  climbError,
  distanceError,
  distanceSummary,
  formatLength,
  formatRate,
  parseDistance,
  rateValue,
  readDetails,
  repeatLabel,
  secondsAtTarget,
} from '@/components/activity/formats/distance/logic'
import { buildPlan, planPosition } from '@/components/activity/formats/distance/plan'
import { distanceProfile } from '@/components/activity/formats/distance/profile'
import { defaultDistanceSetup, type DistanceSetup, readSetup } from '@/components/activity/formats/distance/setup'
import { SPORTS } from '@/lib/activity/sports'
import type { ActivityDraft, ActivityEvent, ActivityResult, ActivityView } from '@/lib/activity/types'

const RUN = distanceProfile('running')
const SWIM = distanceProfile('swimming')
const BIKE = distanceProfile('cycling')

const at = (type: 'pause' | 'resume' | 'finish', t: number): ActivityEvent => ({ type, at: t * 1_000 })
const mark = (kind: string, t: number): ActivityEvent => ({ type: 'mark', at: t * 1_000, kind })
const draft = (sportKey: string, setup: Partial<DistanceSetup> | undefined, events: ActivityEvent[]): ActivityDraft => ({
  id: 'current',
  clientId: 'c',
  sportKey,
  sportLabel: 'X',
  format: 'distance',
  events: [{ type: 'start', at: 0 }, ...events],
  setup,
  fields: {},
  perceivedEffort: null,
})
/** Aller-retour par la base : le JSON relu doit redonner la même séance. */
const view = (sportKey: string, result: ActivityResult, seconds: number): ActivityView => ({
  sport_key: sportKey,
  format: 'distance',
  moving_seconds: seconds,
  distance_m: result.distanceM ?? null,
  details: JSON.parse(JSON.stringify(result.details)) as ActivityView['details'],
})
const ran = (laps: number[], lapM = 1_000): ActivityView =>
  view('running', { distanceM: laps.length * lapM, details: { v: 2, laps, lapM } }, laps.reduce((sum, lap) => sum + lap, 0))

describe('distance saisie', () => {
  it('se lit à la française, dans l’unité du sport', () => {
    expect([parseDistance('8,2', 'km'), parseDistance(' 10.25 ', 'km'), parseDistance('1 000', 'm')]).toEqual([8_200, 10_250, 1_000])
    expect(['', 'huit', '0', '8 km', '1001'].map((text) => parseDistance(text, 'km'))).toEqual([null, null, null, null, null])
    expect(distanceError({ distance: 'huit' }, RUN)).toMatch(/kilomètres/)
    expect(distanceError({ distance: '1,5 km' }, SWIM)).toMatch(/mètres/)
    expect([distanceError({}, RUN), distanceError({ distance: ' ' }, RUN)]).toEqual([null, null])
    expect(climbError({ climb: '9001' })).toMatch(/dénivelé/)
    expect(climbError({ climb: '350' })).toBeNull()
  })
  it('le dénivelé caché d’un autre sport ne bloque pas', () => {
    expect(distanceFormat.fieldsError!({ climb: 'x' }, { sportKey: 'running' })).toBeNull()
    expect(distanceFormat.fieldsError!({ climb: 'x' }, { sportKey: 'trail' })).toMatch(/dénivelé/)
  })
})

describe('rythme par sport', () => {
  it('min/km, km/h ou min/100 m', () => {
    expect(formatRate(rateValue(1_800, 5_000, RUN)!, RUN)).toBe('6:00')
    expect(formatRate(rateValue(3_600, 25_000, BIKE)!, BIKE)).toBe('25,0')
    expect(formatRate(rateValue(1_400, 1_000, SWIM)!, SWIM)).toBe('2:20')
    expect(rateValue(600, null, RUN)).toBeNull()
    expect([secondsAtTarget(8_000, 330, RUN), secondsAtTarget(20_000, 20, BIKE), secondsAtTarget(400, 120, SWIM)]).toEqual([2_640, 3_600, 480])
  })
  it('chaque sport de distance a un réglage de départ relu à l’identique', () => {
    for (const { key } of SPORTS.filter(({ format }) => format === 'distance')) {
      const setup = defaultDistanceSetup(key)
      expect(readSetup(setup, key)).toEqual(setup)
    }
    expect(distanceProfile('constructor')).toEqual(distanceProfile('kayak'))
  })
})

describe('tours', () => {
  const laps = Array.from({ length: 8 }, (_, index) => mark('lap', (index + 1) * 330))
  it('8 tours de 1 km donnent 8 km sans rien saisir, une pause ne compte pas', () => {
    const paused = [at('pause', 10), at('resume', 70), ...laps.map((lap) => ({ ...lap, at: lap.at + 60_000 })), at('finish', 2_710)]
    const result = buildDistanceResult({ sportKey: 'running', fields: {}, draft: draft('running', { mode: 'free', lapM: 1_000 }, paused) })
    expect(result).toEqual({ distanceM: 8_000, details: { v: 2, laps: Array(8).fill(330), lapM: 1_000 } })
    expect(distanceSummary(view('running', result, 2_650))).toBe('8 km en 44:10')
  })
  it('la saisie remplace la distance des tours, l’effacer la retire', () => {
    const input = { sportKey: 'running', draft: draft('running', { lapM: 1_000 }, [...laps, at('finish', 2_700)]) }
    expect(buildDistanceResult({ ...input, fields: { distance: '8,2' } }).distanceM).toBe(8_200)
    expect(buildDistanceResult({ ...input, fields: { distance: '' } }).distanceM).toBeNull()
  })
  it('20 allers-retours de 50 m donnent 1 000 m ; longueur inconnue, aucune distance', () => {
    const swim = Array.from({ length: 20 }, (_, index) => mark('lap', (index + 1) * 70))
    expect(buildDistanceResult({ sportKey: 'swimming', fields: {}, draft: draft('swimming', { lapM: 50 }, swim) }).distanceM).toBe(1_000)
    const unknown = buildDistanceResult({ sportKey: 'swimming', fields: {}, draft: draft('swimming', { lapM: 0 }, swim) })
    expect([unknown.distanceM, unknown.details.lapM]).toEqual([null, undefined])
  })
  it('déjà faite : distance et dénivelé, dans les seuls sports concernés', () => {
    const fields = { distance: '12', climb: '640' }
    expect(buildDistanceResult({ sportKey: 'trail', fields })).toEqual({ distanceM: 12_000, details: { v: 2, climbM: 640 } })
    expect(buildDistanceResult({ sportKey: 'running', fields }).details).toEqual({ v: 2 })
  })
})

describe('fractionné', () => {
  const setup = { warm: 60, reps: 3, workKind: 'time', workS: 30, workM: 400, rest: 20, cool: 40 } as const
  const kinds = (plan: ReturnType<typeof buildPlan>) => plan.map(({ kind }) => kind)

  it('pas de récup après la dernière partie rapide, étapes à zéro retirées', () => {
    expect(kinds(buildPlan(setup))).toEqual(['warm', 'fast', 'rest', 'fast', 'rest', 'fast', 'cool'])
    expect(kinds(buildPlan({ ...setup, warm: 0, rest: 0, cool: 0 }))).toEqual(['fast', 'fast', 'fast'])
  })
  it('les étapes en temps s’enchaînent seules, même après une longue absence', () => {
    const plan = buildPlan(setup)
    expect([0, 59, 60, 95, 110].map((t) => planPosition(plan, [], t).index)).toEqual([0, 0, 1, 2, 3])
    expect(planPosition(plan, [], 95)).toMatchObject({ elapsed: 5, lastTap: null })
    const end = planPosition(plan, [], 5_000)
    expect([end.index, end.done.length, end.elapsed]).toEqual([7, 7, 5_000 - 230])
  })
  it('une partie en mètres attend l’appui ; un double appui ne saute rien', () => {
    const plan = buildPlan({ ...setup, workKind: 'distance' })
    expect(planPosition(plan, [], 900).index).toBe(1)
    const position = planPosition(plan, [{ t: 150 }, { t: 151 }], 155)
    expect(position).toMatchObject({ index: 2, elapsed: 5, lastTap: 150 })
    expect(position.done.at(-1)).toEqual({ kind: 'fast', s: 90, m: 400 })
  })
  it('un appui qui tombe avec la fin naturelle ne passe pas l’étape suivante', () => {
    const plan = buildPlan(setup)
    expect(planPosition(plan, [{ t: 61 }], 62).index).toBe(1)
    expect(planPosition(plan, [{ t: 30 }], 40)).toMatchObject({ index: 1, elapsed: 10 })
  })
  it('6 × 400 m s’enregistre avec ses temps ; l’étape interrompue n’a pas de mètres', () => {
    const events = [mark('step', 100), mark('step', 225), mark('step', 350), at('finish', 360)]
    const result = buildDistanceResult({
      sportKey: 'running',
      fields: {},
      draft: draft('running', { ...setup, mode: 'intervals', workKind: 'distance', warm: 0, reps: 6, cool: 0 }, events),
    })
    // 0-100 vite, 100-120 récup, 120-225 vite, 225-245 récup, 245-350 vite, puis récup interrompue.
    expect(result.distanceM).toBeNull()
    expect(result.details.steps).toEqual([
      { kind: 'fast', s: 100, m: 400 },
      { kind: 'rest', s: 20 },
      { kind: 'fast', s: 105, m: 400 },
      { kind: 'rest', s: 20 },
      { kind: 'fast', s: 105, m: 400 },
      { kind: 'rest', s: 10 },
    ])
    expect(distanceSummary(view('running', result, 360))).toBe('3 × 400 m en 6:00')
  })
  it('nomme les répétitions', () => {
    expect(repeatLabel([{ kind: 'fast', s: 30 }, { kind: 'fast', s: 30 }])).toBe('2 × 0:30')
    expect(repeatLabel([{ kind: 'fast', s: 30 }, { kind: 'fast', s: 12 }])).toBe('2 parties rapides')
    expect(repeatLabel([{ kind: 'fast', s: 200, m: 1_000 }, { kind: 'fast', s: 12 }])).toBe('1 × 1 km')
    expect(repeatLabel([{ kind: 'warm', s: 30 }])).toBeNull()
    expect([formatLength(1_500), formatLength(1_025), formatLength(50)].map((text) => text.replace(/\s/g, ' '))).toEqual(['1,5 km', '1 025 m', '50 m'])
  })
})

describe('récap', () => {
  it('meilleurs temps : seulement des tours consécutifs de longueur connue', () => {
    const session = ran([348, 341, 336, 338, 331, 329, 324, 312])
    expect([bestEffort(session, 1_000), bestEffort(session, 5_000), bestEffort(session, 10_000)]).toEqual([312, 1_634, null])
    expect(bestEffort(ran([90, 90], 400), 1_000)).toBeNull()
    expect(sessionEfforts(session, [ran([320])], RUN)).toEqual([
      { meters: 1_000, seconds: 312, isBest: true },
      { meters: 5_000, seconds: 1_634, isBest: false },
    ])
  })
  it('régularité à partir de 4 tours', () => {
    expect(regularity([300, 300, 300], 1_000, RUN)).toBeNull()
    expect(regularity([300, 302, 299, 301], 1_000, RUN)).toMatch(/régulière/)
    expect(regularity([348, 341, 336, 338, 331, 329, 324, 312], 1_000, RUN)).toBe('Seconde moitié plus rapide de 17 s au km.')
    expect(regularity([60, 60, 70, 70], 50, SWIM)).toBe('Seconde moitié plus lente de 20 s aux 100 m.')
  })
  it('compare à la dernière distance proche', () => {
    const session = ran(Array(8).fill(320))
    const near = ran(Array(8).fill(332))
    expect(comparable(session, [ran([300]), near])).toBe(near)
    expect(comparable(session, [ran([300])])).toBeNull()
    expect(compareRates(session, near, RUN)).toBe('12 s au km plus vite')
    expect(compareRates(near, session, RUN)).toBe('12 s au km plus lentement')
    expect(compareRates(session, session, RUN)).toBe('Même rythme, 5:20 /km')
  })
  it('plus longue distance à partir de la troisième', () => {
    expect(longestNote(ran([300, 300]), [ran([300])], RUN)).toBeNull()
    expect(longestNote(ran([300, 300]), [ran([300]), ran([300])], RUN)).toMatch(/3 dernières séances : 2 km/)
  })
})

describe('relecture', () => {
  it('une séance de la version 1 garde ses tours', () => {
    const old = view('running', { distanceM: 2_000, details: { v: 1, laps: [300, 290] } }, 600)
    expect(readDetails(old)).toEqual({ laps: [300, 290], lapM: null, steps: [], goal: null, climbM: null, gps: false, track: null })
    expect(distanceSummary(old)).toBe('2 km en 10:00')
  })
  it('un détail abîmé est ignoré', () => {
    const broken = { v: 9, laps: 'x', lapM: -1, steps: [null, { kind: 'x', s: 3 }, { kind: 'fast' }], goal: 4, climbM: '3' }
    expect(readDetails({ details: broken })).toEqual({ laps: [], lapM: null, steps: [], goal: null, climbM: null, gps: false, track: null })
  })
  it('un réglage abîmé ou d’une autre version retombe sur des valeurs utilisables', () => {
    const setup = readSetup({ mode: 'gps', lapM: 333, reps: 999, warm: 'x', target: 1, workS: NaN }, 'running')
    expect(setup).toMatchObject({ mode: 'free', lapM: 1_000, reps: 30, warm: 600, target: 0, workS: 60 })
  })
})
