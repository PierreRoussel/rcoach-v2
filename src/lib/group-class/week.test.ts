import { describe, expect, it } from 'vitest'

import { groupByDay, placeDaySessions, visibleHours, weekLabel, weekStart } from '@/lib/group-class/week'

const session = (id: string, start: string, end: string, time_zone = 'Europe/Paris') => ({
  id,
  starts_at: start,
  ends_at: end,
  time_zone,
})

describe('semaine', () => {
  it('commence le lundi et s’écrit même à cheval sur deux mois', () => {
    expect(weekLabel(weekStart('2027-01-12'))).toBe('11 – 17 janvier 2027')
    expect(weekLabel(weekStart('2027-01-01'))).toBe('28 décembre – 3 janvier 2027')
  })
})

describe('placeDaySessions', () => {
  it('met côte à côte deux séances qui se chevauchent, pas les suivantes', () => {
    const placed = placeDaySessions([
      session('a', '2027-01-12T18:00:00Z', '2027-01-12T19:00:00Z'),
      session('b', '2027-01-12T18:30:00Z', '2027-01-12T19:30:00Z'),
      session('c', '2027-01-12T20:00:00Z', '2027-01-12T21:00:00Z'),
    ])
    expect(placed.map(({ lane, lanes }) => [lane, lanes])).toEqual([[0, 2], [1, 2], [0, 1]])
    expect(placed[0].start).toBe(19)
  })
})

describe('jours et heures', () => {
  it('range une séance au jour du lieu, pas à celui de l’appareil', () => {
    const late = session('a', '2027-01-13T02:00:00Z', '2027-01-13T03:00:00Z', 'America/New_York')
    expect([...groupByDay([late]).keys()]).toEqual(['2027-01-12'])
    expect(visibleHours([late])).toEqual({ from: 8, to: 23 })
    expect(visibleHours([])).toEqual({ from: 8, to: 20 })
  })
})
