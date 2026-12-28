import { describe, expect, it } from 'vitest'

import { findHabits, habitText } from './habits'

const starts = ['2026-08-01', '2026-08-30', '2026-09-28', '2026-10-28']
const today = '2026-11-05'
const on = (days: string[], name = 'Crampes') => Object.fromEntries(days.map((day) => [day, [name]]))

describe('vos habitudes', () => {
  it('décrit un symptôme qui revient au début de ses cycles', () => {
    const [habit] = findHabits(starts, on(['2026-08-01', '2026-08-31', '2026-09-29']), today)
    expect(habit).toMatchObject({ symptom: 'Crampes', when: 'start', cyclesWith: 3, cycles: 3, restNoted: 0 })
    expect(habitText(habit!)).toBe('Les 3 premiers jours : 3 cycles sur 3. Reste du temps : 0 jour sur 79.')
  })
  it('décrit aussi les jours d’avant', () => {
    expect(findHabits(starts, on(['2026-08-28', '2026-09-26', '2026-10-25'], 'Plus faim'), today)[0]).toMatchObject({ when: 'before' })
  })
  it('se tait avant 3 cycles, si c’est rare ou si c’est aussi fréquent le reste du temps', () => {
    expect(findHabits(starts.slice(0, 3), on(['2026-08-01', '2026-08-30']), today)).toEqual([])
    expect(findHabits(starts, on(['2026-08-01', '2026-08-31']), today)).toEqual([])
    const daily = Array.from({ length: 88 }, (_, i) => new Date(Date.UTC(2026, 7, 1 + i)).toISOString().slice(0, 10))
    expect(findHabits(starts, on(daily), today)).toEqual([])
  })
})
