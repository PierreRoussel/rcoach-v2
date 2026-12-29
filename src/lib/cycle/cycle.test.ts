import { expect, it } from 'vitest'

import { cycleDay, cycleProfile, estimateNextPeriod, shouldSuggestMedicalAdvice, usualPeriodDays } from './cycle'

const DAY = 86_400_000
const key = (n: number) => new Date(Date.parse('2026-01-01T00:00:00Z') + n * DAY).toISOString().slice(0, 10)
/** Débuts successifs à partir des durées de cycle ; aujourd'hui = 2 jours après le dernier. */
function from(...lengths: number[]) {
  let day = 0
  const starts = [key(0), ...lengths.map((n) => key((day += n)))]
  return { starts, today: key(day + 2), last: day }
}
const window = (a: number, b: number, wide: boolean, source: 'noted' | 'declared' = 'noted') => ({ kind: 'window', from: key(a), to: key(b), wide, source })

it('ne suppose aucune durée tant que la personne n’a rien noté ni déclaré', () => {
  expect(estimateNextPeriod({ starts: [], today: key(0) })).toEqual({ kind: 'none', reason: 'no_period' })
  expect(estimateNextPeriod(from())).toEqual({ kind: 'none', reason: 'not_enough' })
  expect(estimateNextPeriod(from(28, 29))).toEqual({ kind: 'none', reason: 'not_enough' })
})
it('la même date donne une fourchette différente selon la personne', () => {
  const short = from(21, 22, 21), long = from(35, 37, 36)
  expect(estimateNextPeriod(short)).toEqual(window(short.last + 19, short.last + 24, false))
  expect(estimateNextPeriod(long)).toEqual(window(long.last + 33, long.last + 39, false))
})
it('cycles variables : une fourchette large plutôt qu’aucune réponse', () => {
  const s = from(24, 38, 29, 33)
  expect(estimateNextPeriod(s)).toEqual(window(s.last + 19, s.last + 43, true))
})
it('chaque cycle noté déplace la fourchette, sur les 6 derniers', () => {
  const s = from(24, 30, 30, 31, 30, 31, 30)
  expect(cycleProfile(s).lengths).toEqual([30, 30, 31, 30, 31, 30])
  expect(estimateNextPeriod(s)).toEqual(window(s.last + 29, s.last + 32, false))
})
it('la durée déclarée sert dès les premières règles, puis laisse la place aux cycles notés', () => {
  const declared = { shortest: 26, longest: 34 }
  const first = from(), third = from(40, 41, 40)
  expect(estimateNextPeriod({ ...first, declared })).toEqual(window(24, 36, false, 'declared'))
  expect(cycleProfile({ ...from(38), declared }).range).toEqual({ shortest: 26, longest: 38 })
  expect(estimateNextPeriod({ ...third, declared })).toEqual(window(third.last + 38, third.last + 43, false))
})
it('un cycle deux fois plus long : question posée, et la réponse change le calcul', () => {
  const s = from(28, 29, 57, 28), gap = { from: key(57), to: key(114), days: 57 }
  expect(cycleProfile(s)).toMatchObject({ lengths: [28, 29, 28], gap })
  expect(cycleProfile({ ...s, answers: { [gap.from]: 'missed' } })).toMatchObject({ lengths: [28, 29, 28], gap: null })
  expect(cycleProfile({ ...s, answers: { [gap.from]: 'real' } })).toMatchObject({ range: { shortest: 28, longest: 57 }, gap: null })
})
it('des cycles longs mais habituels ne sont jamais pris pour un oubli', () => {
  expect(cycleProfile(from(62, 70, 66))).toMatchObject({ lengths: [62, 70, 66], gap: null })
})
it('après plus de 90 jours, l’ancien historique ne sert plus', () =>
  expect(estimateNextPeriod(from(28, 28, 28, 200))).toEqual({ kind: 'none', reason: 'not_enough' }))
it('fourchette dépassée : pas de nouvelle date inventée', () => {
  const s = from(28, 28, 29)
  expect(estimateNextPeriod({ ...s, today: key(s.last + 31) }).kind).toBe('window')
  expect(estimateNextPeriod({ ...s, today: key(s.last + 32) })).toEqual({ kind: 'none', reason: 'overdue' })
})
it('ignore doublon proche, date future ou illisible', () => {
  const s = from(28, 28, 28)
  expect(estimateNextPeriod({ ...s, starts: [...s.starts, key(s.last + 2), key(400), 'xx'] })).toEqual(estimateNextPeriod(s))
  expect(cycleDay([...s.starts, key(400)], s.today)).toBe(3)
})
it('la durée des règles est la sienne', () => {
  expect(usualPeriodDays([{ start: key(0), end: null }])).toBeNull()
  expect(usualPeriodDays([{ start: key(0), end: key(2) }, { start: key(30), end: key(33) }, { start: key(60), end: key(62) }])).toBe(3)
})
it('message des 90 jours : jamais en pause ni estimation coupée', () => {
  const at = (today: string, estimateEnabled = true, paused = false) => shouldSuggestMedicalAdvice(['2026-01-01'], today, { estimateEnabled, paused })
  expect([at('2026-04-01'), at('2026-04-02'), at('2026-04-02', false), at('2026-04-02', true, true)]).toEqual([false, true, false, false])
})
