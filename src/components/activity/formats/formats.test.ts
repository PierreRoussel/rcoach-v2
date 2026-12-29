import { describe, expect, it } from 'vitest'

import { buildClassResult, classMoments } from '@/components/activity/formats/class/logic'
import {
  buildDistanceResult,
  distanceFieldsError,
  distanceSummary,
  lapDurations,
  paceSeconds,
  parseKilometers,
} from '@/components/activity/formats/distance/logic'
import { buildMatchResult, matchFieldsError, matchScore, matchSummary } from '@/components/activity/formats/match/logic'
import { activityFormat } from '@/components/activity/formats/registry'
import { buildWodResult, wodSummary } from '@/components/activity/formats/wod/logic'
import { ACTIVITY_FORMATS, type ActivityDraft, type ActivityResult, type ActivityView } from '@/lib/activity/types'

const draft = (marks: Array<[number, string, unknown?]>): ActivityDraft => ({
  id: 'current',
  clientId: 'c',
  sportKey: 'x',
  sportLabel: 'X',
  format: 'free',
  events: [{ type: 'start', at: 0 }, ...marks.map(([t, kind, value]) => ({ type: 'mark' as const, at: t * 1_000, kind, value }))],
  fields: {},
  perceivedEffort: null,
})
/** Aller-retour par la base : le JSON relu doit redonner la même séance. */
const view = (result: ActivityResult, seconds: number): ActivityView => ({
  sport_key: 'x',
  format: 'free',
  moving_seconds: seconds,
  distance_m: result.distanceM ?? null,
  details: JSON.parse(JSON.stringify(result.details)) as ActivityView['details'],
})

describe('distance', () => {
  it('lit les kilomètres tapés à la française', () => {
    expect(parseKilometers('8,2')).toBe(8_200)
    expect(parseKilometers(' 10.25 ')).toBe(10_250)
    expect([parseKilometers(''), parseKilometers('huit'), parseKilometers('0')]).toEqual([null, null, null])
    expect(distanceFieldsError({ kilometers: '8 km' })).toMatch(/nombre/)
    expect(distanceFieldsError({})).toBeNull()
  })
  it('garde tours, distance et allure', () => {
    const activity = view(buildDistanceResult({ draft: draft([[300, 'lap'], [590, 'lap']]), fields: { kilometers: '2' } }), 600)
    expect(lapDurations(activity)).toEqual([300, 290])
    expect(distanceSummary(activity)).toBe('2 km en 10:00')
    expect(paceSeconds(600, 2_000)).toBe(300)
    expect(paceSeconds(600, null)).toBeNull()
  })
})

describe('wod', () => {
  it('compte les tours', () => {
    expect(wodSummary(view(buildWodResult({ draft: draft([[90, 'round'], [190, 'round']]) }), 720))).toBe('2 tours en 12 min')
    expect(wodSummary(view(buildWodResult({}), 720))).toBe('12 min')
  })
})

describe('cours', () => {
  it('garde les moments marqués', () => {
    expect(classMoments(view(buildClassResult({ draft: draft([[760, 'moment']]) }), 3_000))).toEqual([760])
  })
})

describe('match', () => {
  const played = draft([[10, 'point', 'us'], [20, 'point', 'them'], [30, 'point', 'us']])
  it('compte le score, que la saisie finale peut corriger', () => {
    const activity = view(buildMatchResult({ draft: played, fields: {} }), 5_400)
    expect(matchScore(activity)).toEqual({ us: 2, them: 1 })
    expect(matchSummary(activity)).toBe('2 à 1, 1 h 30')
    expect(matchScore(view(buildMatchResult({ draft: played, fields: { us: '6', them: '4' } }), 1))).toEqual({ us: 6, them: 4 })
    expect(matchFieldsError({ us: '6' })).toMatch(/deux scores/)
  })
})

describe('registre', () => {
  it('chaque format a son module, un format inconnu reste lisible', () => {
    for (const format of ACTIVITY_FORMATS) expect(activityFormat(format).format).toBe(format)
    expect(activityFormat('plongee').format).toBe('free')
  })
  it('un détail abîmé ne casse aucun résumé', () => {
    for (const format of ACTIVITY_FORMATS) {
      const activity: ActivityView = {
        sport_key: 'x',
        format,
        moving_seconds: 60,
        distance_m: null,
        details: { v: 99, laps: 'x', rounds: null, moments: [null, 3], points: {}, score: 4 },
      }
      expect(activityFormat(format).summary(activity)).toMatch(/1/)
    }
  })
})
