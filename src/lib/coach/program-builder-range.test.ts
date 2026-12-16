import { describe, expect, it } from 'vitest'

import {
  datesInDayRange,
  durationPresetFromWeeks,
  expandBoundedRecurrenceSlots,
  isDateInDayRange,
  normalizeDayRange,
  programEndDate,
} from '@/lib/coach/program-builder'

const day = (iso: string) => new Date(`${iso}T12:00:00`)
const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

describe('plages de jours', () => {
  it('normalise une plage sélectionnée à l’envers', () => {
    const range = normalizeDayRange(day('2026-12-20'), day('2026-12-16'))
    expect(iso(range.start)).toBe('2026-12-16')
    expect(iso(range.end)).toBe('2026-12-20')
  })

  it('liste chaque jour inclus', () => {
    const days = datesInDayRange({ start: day('2026-12-30'), end: day('2027-01-02') })
    expect(days.map(iso)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })

  it('teste l’appartenance à la plage', () => {
    const range = { start: day('2026-12-16'), end: day('2026-12-18') }
    expect(isDateInDayRange(range, day('2026-12-17'))).toBe(true)
    expect(isDateInDayRange(range, day('2026-12-19'))).toBe(false)
  })
})

describe('programEndDate', () => {
  it('renvoie le dimanche de la dernière semaine', () => {
    expect(iso(programEndDate('2026-12-16', 2)!)).toBe('2026-12-27')
  })
})

describe('expandBoundedRecurrenceSlots', () => {
  const base = { startDateIso: '2026-12-14', durationWeeks: 12 }

  it('répète chaque semaine entre début et fin', () => {
    const slots = expandBoundedRecurrenceSlots({
      ...base,
      anchorDate: day('2026-12-16'),
      intervalWeeks: 1,
      from: day('2026-12-21'),
      until: day('2027-01-13'),
    })
    expect(slots.map((slot) => iso(slot.date))).toEqual([
      '2026-12-23',
      '2026-12-30',
      '2027-01-06',
      '2027-01-13',
    ])
    expect(slots[0]).toMatchObject({ weekIndex: 1, dayOfWeek: 2 })
  })

  it('toutes les 2 semaines, sans fin = fin du programme', () => {
    const slots = expandBoundedRecurrenceSlots({
      ...base,
      anchorDate: day('2026-12-14'),
      intervalWeeks: 2,
    })
    expect(slots).toHaveLength(6)
    expect(slots.at(-1)!.weekIndex).toBe(10)
  })

  it('borne la fin à la durée du programme', () => {
    const slots = expandBoundedRecurrenceSlots({
      ...base,
      durationWeeks: 2,
      anchorDate: day('2026-12-14'),
      intervalWeeks: 1,
      until: day('2027-06-01'),
    })
    expect(slots).toHaveLength(2)
  })
})

describe('durationPresetFromWeeks', () => {
  it('retrouve un préréglage ou bascule en personnalisé', () => {
    expect(durationPresetFromWeeks(12)).toBe('3m')
    expect(durationPresetFromWeeks(9)).toBe('custom')
  })
})
