import { describe, expect, it } from 'vitest'

import {
  buildMatchResult,
  EXTRA,
  isCorrected,
  matchFields,
  matchFieldsError,
  matchForm,
  matchSummary,
  MINE,
  POINT,
  readMatch,
  resultText,
  scoreText,
  setsScore,
  SKIP,
} from '@/components/activity/formats/match/logic'
import { defaultRules } from '@/components/activity/formats/match/rules'
import type { ActivityDraft, ActivityFields, ActivityView } from '@/lib/activity/types'

function draft(sportKey: string, marks: Array<[string, unknown?]>, extra: Partial<ActivityDraft> = {}, step = 60): ActivityDraft {
  return {
    id: 'current',
    clientId: 'c',
    sportKey,
    sportLabel: sportKey,
    format: 'match',
    events: [
      { type: 'start', at: 0 },
      ...marks.map(([kind, value], index) => ({ type: 'mark' as const, at: (index + 1) * step * 1_000, kind, value })),
      { type: 'finish', at: (marks.length + 1) * step * 1_000 },
    ],
    fields: {},
    perceivedEffort: null,
    ...extra,
  }
}
const taps = (text: string): Array<[string, unknown]> => [...text].map((letter) => [POINT, letter === 'u' ? 'us' : 'them'])
/** Aller-retour par la base. */
function saved(sportKey: string, input: { draft?: ActivityDraft; fields?: ActivityFields }): ActivityView {
  const { details } = buildMatchResult({ sportKey, draft: input.draft, fields: input.fields ?? {} })
  return { sport_key: sportKey, format: 'match', moving_seconds: 5_400, distance_m: null, details: JSON.parse(JSON.stringify(details)) }
}

describe('match enregistré', () => {
  it('padel : sets, vainqueur et résumé', () => {
    const activity = saved('padel', { draft: draft('padel', taps('uuuuuu' + 'tttttt' + 'uuutuuu')) })
    expect(activity.details).toMatchObject({ v: 2, score: { us: 2, them: 1 }, result: 'win', sets: [[6, 0], [0, 6], [6, 1]] })
    expect(matchSummary(activity)).toBe('Victoire 6-0 0-6 6-1, 1 h 30')
    expect(isCorrected(readMatch(activity))).toBe(false)
  })
  it('un set interrompu ne donne pas la victoire', () => {
    const activity = saved('padel', { draft: draft('padel', taps('uuuuuu' + 'tttttt' + 'uu')) })
    expect(activity.details).toMatchObject({ result: 'draw', score: { us: 1, them: 1 } })
    expect(resultText(readMatch(activity))).toBe('Un set partout')
    // Aucun set allé au bout : celui qui mène l'emporte.
    expect(setsScore(defaultRules('tennis'), [{ us: 4, them: 2 }])).toEqual({ us: 1, them: 0 })
  })
  it('la correction finale l’emporte, et le film le sait', () => {
    const played = draft('padel', taps('uuuuut'))
    expect(matchFields({}, { sportKey: 'padel', draft: played }).score).toEqual([['5', '1']])
    const activity = saved('padel', { draft: played, fields: { score: [['6', '1']] } })
    expect(scoreText(readMatch(activity))).toBe('6-1')
    expect(isCorrected(readMatch(activity))).toBe(true)
  })
  it('basket : valeurs, points et passes de l’athlète', () => {
    const played = draft('basketball', [
      [POINT, { side: 'us', value: 3 }],
      [MINE, { point: 0, what: 'goal' }],
      [POINT, { side: 'them', value: 2 }],
      [POINT, { side: 'us', value: 2 }],
      [MINE, { point: 2, what: 'goal' }],
      [MINE, { point: 2, what: 'assist' }],
    ])
    const activity = saved('basketball', { draft: played })
    expect(activity.details).toMatchObject({ score: { us: 5, them: 2 }, values: [3, 2, 2], goals: 3, assists: 1 })
    expect(matchSummary(activity)).toBe('Victoire 5 à 2, 1 h 30')
  })
  it('un but annulé disparaît des buts de l’athlète', () => {
    const played = draft('football', [[MINE, { point: 0, what: 'goal' }], [POINT, 'them']])
    expect(saved('football', { draft: played }).details).not.toHaveProperty('goals')
  })
  it('boxe : rounds comptés, résultat seulement pour un combat', () => {
    const setup = { kind: 'rounds', work: 120, rest: 60, count: 2 }
    const played = draft('boxing', [[SKIP], [SKIP], [EXTRA]], { setup }, 100)
    // Round 1 écourté à 100 s, repos jusqu'à 160, round 2 passé à 200 s.
    const activity = saved('boxing', { draft: played, fields: { type: 'sparring', result: 'win', partner: ' Inès ' } })
    expect(activity.details).toMatchObject({ rounds: 2, roundSeconds: [100, 40], type: 'sparring', partner: 'Inès' })
    expect(activity.details).not.toHaveProperty('result')
    expect(saved('boxing', { fields: { rounds: '4', type: 'fight', result: 'loss' } }).details).toMatchObject({ rounds: 4, result: 'loss' })
  })
  it('déjà faite : tout est facultatif, un score à moitié bloque', () => {
    expect(matchSummary(saved('football', {}))).toBe('1 h 30')
    expect(matchFieldsError({}, { sportKey: 'football' })).toBeNull()
    expect(matchFieldsError({ score: [['6', '']] }, { sportKey: 'padel' })).toMatch(/deux scores/)
    expect(scoreText(readMatch(saved('padel', { fields: { score: [['6', '4'], ['', '']] } })))).toBe('6-4')
  })
})

describe('forme récente', () => {
  const played = (us: string, them: string, against = '') => saved('football', { fields: { score: [[us, them]], against } })
  it('range les derniers matchs et le bilan contre le même adversaire', () => {
    const form = matchForm(played('2', '1', 'Léo'), [played('0', '1', 'leo '), played('1', '1'), saved('football', {}), played('3', '0', 'LEO')])
    expect(form.recent).toEqual(['win', 'draw', 'loss', 'win'])
    expect(form.against).toEqual({ name: 'Léo', wins: 2, losses: 1 })
  })
  it('sans résultat, rien à montrer', () => {
    expect(matchForm(saved('football', {}), [played('1', '0')])).toEqual({ recent: [], against: null })
  })
})

it('relit des détails abîmés sans casser', () => {
  const broken = { sport_key: 'padel', details: { v: 9, sets: [[1], 'x', [6, 4]], score: { us: -1 }, points: {}, result: 'toString', at: ['a'] } }
  expect(readMatch(broken)).toMatchObject({ sets: [{ us: 6, them: 4 }], score: null, points: [], result: null, at: [] })
})
