import { describe, expect, it } from 'vitest'

import {
  activityDots,
  buildFreeResult,
  climbChoice,
  draftHoles,
  freeData,
  freeFieldsError,
  freeProgress,
  freeStats,
  freeSummary,
  gestureOf,
  lastGesture,
  MAX_DOTS,
  orbit,
  pyramid,
  stepGrade,
} from '@/components/activity/formats/free/logic'
import type { ActivityDraft, ActivityFields, ActivityResult, ActivityView } from '@/lib/activity/types'

type Mark = [kind: string, value?: unknown]
const draft = (sportKey: string, marks: Mark[], fields: ActivityFields = {}): ActivityDraft => ({
  id: 'current',
  clientId: 'c',
  sportKey,
  sportLabel: 'X',
  format: 'free',
  events: [{ type: 'start', at: 0 }, ...marks.map(([kind, value], index) => ({ type: 'mark' as const, at: (index + 1) * 1_000, kind, value }))],
  fields,
  perceivedEffort: null,
})
const view = (sport_key: string, result: ActivityResult, seconds = 3_600): ActivityView => ({
  sport_key,
  format: 'free',
  moving_seconds: seconds,
  distance_m: null,
  details: JSON.parse(JSON.stringify(result.details)) as ActivityView['details'],
})
const played = (sportKey: string, marks: Mark[], fields: ActivityFields = {}) =>
  view(sportKey, buildFreeResult({ draft: draft(sportKey, marks, fields), fields }))
const climb = (grade: string, outcome = 'top', mode = 'bloc'): Mark => ['climb', { mode, grade, outcome }]
const times = (count: number, mark: Mark): Mark[] => Array.from({ length: count }, () => mark)

describe('geste par sport', () => {
  it('choisit le geste, et aucun pour un sport qui n’en a pas besoin', () => {
    expect(['climbing', 'golf', 'skiing', 'surfing', 'other', 'horse_riding', 'boxing', 'constructor'].map(gestureOf)).toEqual([
      'climb', 'golf', 'count', 'count', 'count', 'none', 'none', 'none',
    ])
  })
})

describe('escalade', () => {
  const session = played('climbing', [climb('5', 'flash'), climb('6A+', 'fail'), climb('6A+'), climb('6B', 'fail'), climb('6a', 'top', 'voie')])
  it('résume réussites et plus dur du mode principal', () => {
    expect(freeSummary(session)).toBe('3 réussis jusqu’au 6A+, 1 h 00')
    expect(freeStats(session)).toEqual([{ label: 'Réussis', value: '3' }, { label: 'Plus dur', value: '6A+' }])
    expect(pyramid(freeData(session).climbs, 'bloc')).toEqual([
      { grade: '6B', sent: 0, failed: 1 },
      { grade: '6A+', sent: 1, failed: 1 },
      { grade: '5', sent: 1, failed: 0 },
    ])
  })
  it('garde une séance où tout a raté, sans plus dur', () => {
    const failed = played('climbing', [climb('7A', 'fail')])
    expect(freeSummary(failed)).toBe('0 réussi, 1 h 00')
    expect(freeStats(failed)).toEqual([{ label: 'Réussi', value: '0' }])
  })
  it('règle la cotation sans sortir de l’échelle', () => {
    expect(climbChoice({})).toEqual({ mode: 'bloc', grade: '5' })
    expect(climbChoice({ climbMode: 'voie', climbGrade: '6A' })).toEqual({ mode: 'voie', grade: '5a' })
    expect(climbChoice({ climbGrade: '' }).grade).toBe('')
    expect(stepGrade({ mode: 'bloc', grade: '3' }, -1)).toBe('')
    expect(stepGrade({ mode: 'bloc', grade: '' }, -1)).toBeNull()
    expect(stepGrade({ mode: 'voie', grade: '9a' }, 1)).toBeNull()
  })
  it('ne compare la cotation que dans le même mode', () => {
    expect(freeProgress(session, played('climbing', [climb('6A')]))).toBe('6A+ réussi, contre 6A la fois d’avant.')
    expect(freeProgress(session, played('climbing', [climb('5a', 'top', 'voie')]))).toBe('2 réussites de plus que la fois d’avant.')
    expect(freeProgress(session, played('climbing', times(3, climb('7A'))))).toBeNull()
  })
})

describe('golf', () => {
  it('compte les coups par trou et ignore un trou vide', () => {
    const marks: Mark[] = [['hole'], ...times(4, ['stroke']), ['hole'], ['hole'], ...times(3, ['stroke']), ['hole']]
    expect(draftHoles(draft('golf', marks))).toEqual([4, 3, 0])
    const round = played('golf', marks)
    expect(freeData(round).holes).toEqual([4, 3])
    expect(freeSummary(round)).toBe('7 coups sur 2 trous, 1 h 00')
    expect(lastGesture(draft('golf', marks))).toBe('hole')
  })
  it('compare seulement le même nombre de trous', () => {
    const past = (strokes: string, holeCount: string) => view('golf', buildFreeResult({ fields: { strokes, holeCount } }))
    expect(freeProgress(past('90', '18'), past('95', '18'))).toBe('5 coups de moins que la fois d’avant.')
    expect(freeProgress(past('45', '9'), past('95', '18'))).toBeNull()
    expect(freeProgress(past('99', '18'), past('95', '18'))).toBeNull()
  })
})

describe('compteur et note', () => {
  it('parle la langue du sport', () => {
    expect(freeSummary(played('skiing', times(12, ['count'])))).toBe('12 descentes, 1 h 00')
    expect(freeSummary(played('surfing', [['count']]))).toBe('1 vague, 1 h 00')
    expect(freeSummary(played('other', times(3, ['count'])))).toBe('3 au compteur, 1 h 00')
    expect(freeProgress(played('skiing', times(4, ['count'])), played('skiing', [['count']]))).toBe('3 descentes de plus que la fois d’avant.')
    expect(freeProgress(played('skiing', [['count']]), undefined)).toBeNull()
  })
  it('lit la saisie d’une séance déjà faite, et la refuse si elle est inexploitable', () => {
    const past = view('skiing', buildFreeResult({ fields: { count: '15', note: '  Poudreuse  ' } }))
    expect(freeData(past)).toMatchObject({ count: 15, note: 'Poudreuse' })
    expect(freeFieldsError({ count: '0' })).toMatch(/entre 1/)
    expect(freeFieldsError({ holeCount: '72' })).toMatch(/trous/)
    expect(freeFieldsError({ count: '', note: 'x' })).toBeNull()
    expect(buildFreeResult({ fields: { note: '   ' } })).toEqual({ details: { v: 1 } })
  })
  it('borne la note et tient dans la limite de la base', () => {
    const marks = times(400, climb('6A+', 'flash'))
    const { details } = buildFreeResult({ draft: draft('climbing', marks), fields: { note: 'é'.repeat(900) } })
    expect((details.note as string).length).toBe(500)
    expect(new TextEncoder().encode(JSON.stringify(details)).length).toBeLessThan(32_000)
  })
})

describe('lecture prudente', () => {
  it('ignore ce qui est inconnu ou abîmé', () => {
    const broken = view('climbing', {
      details: { v: 9, climbs: [null, 3, { mode: 'bloc', grade: '12Z', outcome: 'top' }], holes: ['4', -1], count: 1.5, note: 4 },
    })
    expect(freeData(broken)).toEqual({ climbs: [], holes: [], count: null, strokes: null, holeCount: null, note: '' })
    expect(freeSummary(broken)).toBe('1 h 00')
  })
})

describe('empreinte', () => {
  it('reste dans le cadre, quel que soit le nombre de gestes', () => {
    for (const count of [0, 1, 12, 13, 24, 25, 300]) {
      const dots = orbit(activityDots(view('skiing', { details: { v: 1, count } })))
      expect(dots).toHaveLength(Math.min(count, MAX_DOTS))
      for (const { x, y, r } of dots) {
        expect(Math.min(x, y) - r).toBeGreaterThanOrEqual(0)
        expect(Math.max(x, y) + r).toBeLessThanOrEqual(200)
      }
    }
  })
  it('distingue un essai raté', () => {
    expect(orbit(activityDots(played('climbing', [climb('5'), climb('5', 'fail')]))).map(({ hollow }) => hollow)).toEqual([false, true])
  })
})
