import { describe, expect, it } from 'vitest'

import {
  defaultRules,
  finishedSetWinner,
  longestStreak,
  playMatch,
  playRounds,
  rallyRules,
  readRules,
  type RoundsRules,
  type SetsRules,
  type Side,
} from '@/components/activity/formats/match/rules'

const side = (letter: string): Side => (letter === 'u' ? 'us' : 'them')
const taps = (text: string) => [...text.replace(/\s/g, '')].map(side)
const rep = (letter: string, count: number) => letter.repeat(count)
const games = (extra: Partial<SetsRules> = {}): SetsRules => ({ ...(defaultRules('padel') as SetsRules), ...extra })
const byPoint = (extra: Partial<SetsRules> = {}) => games({ by: 'point', ...extra })
const scores = (state: ReturnType<typeof playMatch>) => state.sets.map((set) => `${set.us}-${set.them}`)

describe('sets comptés par jeu', () => {
  it('ferme un set à 6 avec 2 jeux d’écart, à 7-5 et à 7-6', () => {
    expect(scores(playMatch(games(), taps(rep('u', 6))))).toEqual(['6-0', '0-0'])
    expect(scores(playMatch(games(), taps(rep('ut', 5) + 'u')))).toEqual(['6-5'])
    expect(scores(playMatch(games(), taps(rep('ut', 5) + 'uu')))).toEqual(['7-5', '0-0'])
    const long = playMatch(games(), taps(rep('ut', 6) + 't'))
    expect(scores(long)).toEqual(['6-7', '0-0'])
    expect(long.setsWon).toEqual({ us: 0, them: 1 })
  })
  it('joue un super tie-break à un set partout', () => {
    const rules = games({ decider: 'tiebreak' })
    const start = rep('u', 6) + rep('t', 6)
    expect(playMatch(rules, taps(start)).sets.at(-1)).toMatchObject({ us: 0, them: 0, short: true })
    expect(scores(playMatch(rules, taps(start + rep('ut', 9) + 'u')))).toEqual(['6-0', '0-6', '10-9'])
    expect(playMatch(rules, taps(start + rep('ut', 9) + 'uu')).setsWon).toEqual({ us: 2, them: 1 })
  })
  it('un match gagné peut continuer', () => {
    expect(scores(playMatch(games(), taps(rep('u', 13))))).toEqual(['6-0', '6-0', '1-0'])
  })
  it('annonce les changements de côté après un nombre impair de jeux', () => {
    expect([1, 2, 3, 6, 7].map((count) => playMatch(games(), taps(rep('u', count))).changeEnds)).toEqual([
      true, false, true, false, true,
    ])
  })
  it('suit le service et les breaks, seulement si on sait qui a commencé', () => {
    expect(playMatch(games(), taps('ut')).serving).toBeNull()
    const state = playMatch(games({ serve: 'us' }), taps('uut'))
    // Nous gardons, nous breakons, ils breakent.
    expect(state.breaks).toEqual({ us: 1, them: 1 })
    expect(state.serving).toBe('them')
  })
})

describe('jeux comptés par point', () => {
  const deuce = 'uuuttt'
  it('annonce 15, 30, 40 et avantage', () => {
    expect(playMatch(byPoint(), taps('uut')).game).toEqual({ us: '30', them: '15' })
    expect(playMatch(byPoint(), taps(deuce)).game).toEqual({ us: '40', them: '40' })
    expect(playMatch(byPoint(), taps(deuce + 'u')).game).toEqual({ us: 'Av', them: '40' })
    expect(playMatch(byPoint(), taps(deuce + 'ut')).game).toEqual({ us: '40', them: '40' })
    expect(scores(playMatch(byPoint(), taps(deuce + 'uu')))).toEqual(['1-0'])
  })
  it('point en or : le premier point après 40-40 gagne', () => {
    expect(scores(playMatch(byPoint({ deuce: 'golden' }), taps(deuce + 't')))).toEqual(['0-1'])
    expect(scores(playMatch(byPoint({ deuce: 'golden' }), taps('uuut')))).toEqual(['0-0'])
  })
  it('star point : deux avantages, puis un point décisif', () => {
    const star = byPoint({ deuce: 'star' })
    expect(scores(playMatch(star, taps(deuce + 'u')))).toEqual(['0-0'])
    expect(scores(playMatch(star, taps(deuce + 'uu')))).toEqual(['1-0'])
    expect(scores(playMatch(star, taps(deuce + 'utt')))).toEqual(['0-0'])
    expect(scores(playMatch(star, taps(deuce + 'uttu')))).toEqual(['0-0'])
    expect(scores(playMatch(star, taps(deuce + 'uttu' + 't')))).toEqual(['0-1'])
  })
  it('tie-break à 7 points, deux d’écart, avec le score du perdant', () => {
    const sixAll = rep('uuuutttt', 6)
    expect(playMatch(byPoint(), taps(sixAll)).sets[0]).toMatchObject({ us: 6, them: 6 })
    const open = playMatch(byPoint(), taps(sixAll + rep('ut', 6) + 'u'))
    expect(open.game).toEqual({ us: '7', them: '6' })
    const closed = playMatch(byPoint(), taps(sixAll + rep('ut', 6) + 'uu'))
    expect(closed.sets[0]).toMatchObject({ us: 7, them: 6, tiebreak: 6, winner: 'us' })
  })
  it('au tie-break, sert une fois puis deux fois chacun', () => {
    const sixAll = rep('uuuutttt', 6)
    const servers = ['', 'u', 'ut', 'utu', 'utut'].map(
      (points) => playMatch(byPoint({ serve: 'us' }), taps(sixAll + points)).serving,
    )
    expect(servers).toEqual(['us', 'them', 'them', 'us', 'us'])
  })
})

describe('sets au point', () => {
  it('badminton : deux points d’écart, plafond à 30 (21) ou 21 (15)', () => {
    expect(scores(playMatch(rallyRules('badminton', 21), taps(rep('ut', 20) + 'u')))).toEqual(['21-20'])
    expect(scores(playMatch(rallyRules('badminton', 21), taps(rep('ut', 29) + 'u')))).toEqual(['30-29', '0-0'])
    expect(scores(playMatch(rallyRules('badminton', 15), taps(rep('ut', 20) + 'u')))).toEqual(['21-20', '0-0'])
  })
  it('volley : 5e set en 15 points, 3e en beach-volley', () => {
    const indoor = rep(rep('u', 25) + rep('t', 25), 2)
    expect(scores(playMatch(rallyRules('volleyball', 25), taps(indoor + rep('u', 15)))).slice(4)).toEqual(['15-0', '0-0'])
    const beach = rep('u', 21) + rep('t', 21)
    expect(scores(playMatch(rallyRules('volleyball', 21), taps(beach + rep('t', 15)))).slice(2)).toEqual(['0-15', '0-0'])
  })
  it('reconnaît un set fini saisi à la main', () => {
    const none = { us: 0, them: 0 }
    expect(finishedSetWinner(games(), { us: 6, them: 4 }, none)).toBe('us')
    expect(finishedSetWinner(games(), { us: 3, them: 2 }, none)).toBeNull()
    expect(finishedSetWinner(games({ decider: 'tiebreak' }), { us: 8, them: 10 }, { us: 1, them: 1 })).toBe('them')
  })
  it('compte la plus longue série', () => {
    expect(longestStreak(taps('utuuutt'), 'us')).toBe(3)
    expect(longestStreak([], 'us')).toBe(0)
  })
})

describe('rounds', () => {
  const rules: RoundsRules = { kind: 'rounds', work: 180, rest: 60, count: 2 }
  it('enchaîne rounds et repos', () => {
    expect(playRounds(rules, 0)).toMatchObject({ phase: 'work', round: 1, left: 180 })
    expect(playRounds(rules, 180)).toMatchObject({ phase: 'rest', round: 2, left: 60, finished: [180] })
    expect(playRounds(rules, 240)).toMatchObject({ phase: 'work', round: 2, left: 180 })
    expect(playRounds(rules, 420)).toMatchObject({ phase: 'done', finished: [180, 180] })
  })
  it('passe une phase, une seule fois par appui', () => {
    expect(playRounds(rules, 90, [90])).toMatchObject({ phase: 'rest', round: 2, left: 60, finished: [90] })
    expect(playRounds(rules, 90, [90, 90])).toMatchObject({ phase: 'work', round: 2, left: 180, finished: [90] })
    expect(playRounds(rules, 200, [90])).toMatchObject({ phase: 'work', round: 2, left: 130 })
  })
  it('ajoute un round, avec 10 s de préparation après la fin', () => {
    expect(playRounds(rules, 500, [], [500])).toMatchObject({ phase: 'prep', round: 3, left: 10, total: 3 })
    expect(playRounds(rules, 510, [], [500])).toMatchObject({ phase: 'work', round: 3, left: 180 })
  })
  it('sans repos, les rounds se suivent', () => {
    expect(playRounds({ ...rules, rest: 0 }, 180)).toMatchObject({ phase: 'work', round: 2, left: 180 })
  })
})

describe('réglages relus', () => {
  it('remplace ce qui est abîmé ou d’un autre sport', () => {
    expect(readRules('padel', { kind: 'sets', by: 'point', deuce: 'x' })).toEqual(byPoint())
    expect(readRules('padel', { kind: 'rounds', work: 1 })).toEqual(games())
    expect(readRules('boxing', { kind: 'rounds', work: 120, rest: -4, count: 1e9 })).toEqual({ kind: 'rounds', work: 120, rest: 60, count: 6 })
    expect(readRules('football', null)).toEqual({ kind: 'goals', values: [1] })
  })
})
