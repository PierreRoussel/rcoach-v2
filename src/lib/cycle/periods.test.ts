import { describe, expect, it } from 'vitest'

import { lastDayOf, periodError, periodToExtend, withPeriodStart } from './periods'

const today = '2026-12-28'
const p = (start: string, end: string | null) => ({ start, end })

describe('noter des règles', () => {
  it('commence aujourd’hui, sans fin', () => {
    expect(withPeriodStart([], today, today)).toEqual([p(today, null)])
  })
  it('reprend sa durée habituelle pour une date passée, un seul jour sinon', () => {
    expect(withPeriodStart([], '2026-12-01', today)).toEqual([p('2026-12-01', '2026-12-01')])
    expect(withPeriodStart([p('2026-10-01', '2026-10-05')], '2026-12-01', today)[1]).toEqual(p('2026-12-01', '2026-12-05'))
  })
  it('avance le début de règles notées juste après, sans doublon', () => {
    expect(withPeriodStart([p('2026-12-03', '2026-12-07')], '2026-12-01', today)).toEqual([p('2026-12-01', '2026-12-07')])
  })
  it('ferme une fin oubliée quand de nouvelles règles commencent', () => {
    expect(withPeriodStart([p('2026-11-20', null)], today, today)).toEqual([p('2026-11-20', '2026-11-20'), p(today, null)])
  })
  it('prolonge des règles récentes seulement après leur fin', () => {
    const list = [p('2026-12-20', '2026-12-22')]
    expect(periodToExtend(list, '2026-12-24')).toBe(list[0])
    expect(periodToExtend(list, '2026-12-19')).toBeUndefined()
    expect(periodToExtend([p('2026-12-01', '2026-12-05')], today)).toBeUndefined()
  })
  it('limite une fin oubliée à 15 jours', () => {
    expect(lastDayOf(p('2026-12-26', null), today)).toBe(today)
    expect(lastDayOf(p('2026-11-01', null), today)).toBe('2026-11-15')
  })
})

describe('corriger des règles', () => {
  const others = [p('2026-11-01', '2026-11-05')]
  it('accepte des dates cohérentes', () => {
    expect(periodError(others, p('2026-11-28', '2026-12-02'), today)).toBeNull()
    expect(periodError(others, p('2026-12-26', null), today)).toBeNull()
  })
  it.each([
    ['date vide', p('', null)],
    ['futur', p('2026-12-29', null)],
    ['fin dans le futur', p('2026-12-26', '2026-12-30')],
    ['fin avant le début', p('2026-12-10', '2026-12-08')],
    ['trop proche', p('2026-11-10', '2026-11-12')],
    ['chevauchement', p('2026-10-10', '2026-11-02')],
    ['sans fin avant d’autres règles', p('2026-10-01', null)],
  ])('refuse : %s', (_label, next) => {
    expect(periodError(others, next, today)).toEqual(expect.any(String))
  })
})
