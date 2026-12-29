import { describe, expect, it } from 'vitest'

import { extensionDates, formatDateKey, formatWeekdays, weeklyDates } from '@/lib/group-class/recurrence'

describe('weeklyDates', () => {
  it('répète le même jour pendant 12 semaines, passage à l’heure d’été compris', () => {
    const dates = weeklyDates('2027-01-12', [2], 12)
    expect(dates).toHaveLength(12)
    expect(dates[0]).toBe('2027-01-12')
    expect(dates.at(-1)).toBe('2027-03-30')
  })

  it('part du premier jour choisi et alterne plusieurs jours', () => {
    // Le 6 janvier 2027 est un mercredi.
    expect(weeklyDates('2027-01-06', [1, 4], 4)).toEqual([
      '2027-01-07',
      '2027-01-11',
      '2027-01-14',
      '2027-01-18',
    ])
  })

  it('plafonne à 26 et refuse une date ou des jours vides', () => {
    expect(weeklyDates('2027-01-12', [2], 80)).toHaveLength(26)
    expect(weeklyDates('', [2], 3)).toEqual([])
    expect(weeklyDates('2027-01-12', [], 3)).toEqual([])
  })
})

describe('extensionDates', () => {
  it('reprend après la dernière séance, au même rythme', () => {
    expect(extensionDates(['2027-01-05', '2027-01-12'], 2, '2027-01-01')).toEqual([
      '2027-01-19',
      '2027-01-26',
    ])
  })

  it('ne propose jamais une date passée pour une série terminée depuis longtemps', () => {
    expect(extensionDates(['2026-01-06'], 1, '2027-01-12')).toEqual(['2027-01-19'])
  })
})

describe('libellés', () => {
  it('écrit les dates et les jours en français', () => {
    expect(formatDateKey('2027-01-12', { year: true })).toBe('mardi 12 janvier 2027')
    expect(formatWeekdays(['2027-01-12', '2027-01-14', '2027-01-19'])).toBe('le mardi et le jeudi')
  })
})
