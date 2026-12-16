import { describe, expect, it } from 'vitest'

import {
  PROGRAM_BUILDER_MAX_WIDTH_CLASS,
  buildCatalogExercisePreviews,
  buildProgramSessionDots,
  buildTemplateExercisePreviews,
  clampProgramMonth,
  expandRecurrenceSlots,
  filterProgramLibraryTemplates,
  formatProgramSessionTime,
  isDateInProgramRange,
  parseProgramBuilderDragId,
  parseProgramDayDropId,
  programDayDropId,
  programLibraryFilterLabel,
  programMonthStarts,
  programTemplateDragId,
  scheduledDateForSession,
  sessionColorToken,
  sessionSlotFromDate,
  sessionsOnDate,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'

function session(
  partial: Partial<ProgramSessionRecord> &
    Pick<ProgramSessionRecord, 'id' | 'week_index' | 'day_of_week'>,
): ProgramSessionRecord {
  return {
    workout_template_id: 'tmpl-a',
    sort_order: 0,
    template_snapshot: { name: 'Push' },
    ...partial,
  }
}

describe('sessionSlotFromDate / scheduledDateForSession', () => {
  it('round-trips a Wednesday start onto week 0 / Wednesday', () => {
    const start = '2026-12-16'
    const date = new Date('2026-12-16T12:00:00')
    expect(sessionSlotFromDate(start, date)).toEqual({
      weekIndex: 0,
      dayOfWeek: 2,
    })

    const mapped = scheduledDateForSession(start, 0, 2)
    expect(mapped?.toISOString().slice(0, 10)).toBe('2026-12-16')
  })

  it('maps the following Monday to week 1', () => {
    expect(sessionSlotFromDate('2026-12-16', new Date('2026-12-21T08:00:00'))).toEqual({
      weekIndex: 1,
      dayOfWeek: 0,
    })
  })

  it('rejects dates before the program Monday', () => {
    expect(sessionSlotFromDate('2026-12-16', new Date('2026-12-13T12:00:00'))).toBeNull()
  })
})

describe('isDateInProgramRange', () => {
  it('includes the last day of a 1-week program', () => {
    expect(isDateInProgramRange('2026-12-14', 1, new Date('2026-12-20T12:00:00'))).toBe(
      true,
    )
  })

  it('excludes the week after duration', () => {
    expect(isDateInProgramRange('2026-12-14', 1, new Date('2026-12-21T12:00:00'))).toBe(
      false,
    )
  })
})

describe('filterProgramLibraryTemplates', () => {
  const templates = [
    { id: 'a', name: 'Push' },
    { id: 'b', name: 'Pull' },
    { id: 'c', name: 'Legs' },
  ]

  it('returns every coach template for Toutes', () => {
    expect(filterProgramLibraryTemplates(templates, 'all', ['a'])).toEqual(templates)
  })

  it('keeps only assigned templates for the program filter', () => {
    expect(filterProgramLibraryTemplates(templates, 'program', ['b', 'c'])).toEqual([
      { id: 'b', name: 'Pull' },
      { id: 'c', name: 'Legs' },
    ])
  })

  it('returns none for Catalogue (catalog is a separate list)', () => {
    expect(filterProgramLibraryTemplates(templates, 'catalog', ['a'])).toEqual([])
  })
})

describe('sessionColorToken', () => {
  it('is stable for a given template id', () => {
    expect(sessionColorToken('tmpl-push')).toBe(sessionColorToken('tmpl-push'))
  })

  it('varies across ids', () => {
    const tokens = new Set(
      ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map(sessionColorToken),
    )
    expect(tokens.size).toBeGreaterThan(1)
  })
})

describe('sessionsOnDate / dots', () => {
  const sessions = [
    session({
      id: 's1',
      week_index: 0,
      day_of_week: 0,
      workout_template_id: 'push',
    }),
    session({
      id: 's2',
      week_index: 0,
      day_of_week: 2,
      workout_template_id: 'pull',
      template_snapshot: { name: 'Pull A' },
    }),
  ]

  it('lists sessions for the matching calendar day', () => {
    const monday = sessionsOnDate(sessions, '2026-12-14', new Date('2026-12-14T12:00:00'))
    expect(monday.map((item) => item.id)).toEqual(['s1'])
  })

  it('builds at most three colored dots keyed by ISO date', () => {
    const dots = buildProgramSessionDots(
      sessions,
      '2026-12-14',
      (item) => item.workout_template_id,
    )
    expect(dots.get('2026-12-14')?.[0]?.token).toBe(sessionColorToken('push'))
    expect(dots.get('2026-12-16')?.[0]?.label).toBe('pull')
  })
})

describe('formatProgramSessionTime', () => {
  it('normalizes Hasura TIME to HH:mm', () => {
    expect(formatProgramSessionTime('18:00:00')).toBe('18:00')
    expect(formatProgramSessionTime('7:05')).toBe('07:05')
  })

  it('returns null when empty', () => {
    expect(formatProgramSessionTime(null)).toBeNull()
    expect(formatProgramSessionTime('nope')).toBeNull()
  })
})

describe('programLibraryFilterLabel', () => {
  it('uses the program name for the program filter', () => {
    expect(programLibraryFilterLabel('program', 'Force 12 sem')).toBe('Force 12 sem')
    expect(programLibraryFilterLabel('all')).toBe('Toutes')
    expect(programLibraryFilterLabel('catalog')).toBe('Catalogue RCoach')
  })
})

describe('PROGRAM_BUILDER_MAX_WIDTH_CLASS', () => {
  it('centers a 5xl cap for the two-pane builder', () => {
    expect(PROGRAM_BUILDER_MAX_WIDTH_CLASS).toBe('mx-auto w-full max-w-[1800px]')
  })
})

describe('programMonthStarts', () => {
  it('lists each calendar month covered by a 12-week program', () => {
    const months = programMonthStarts('2026-12-14', 12)
    expect(months.map((date) => date.toISOString().slice(0, 7))).toEqual([
      '2026-12',
      '2027-01',
      '2027-02',
      '2027-03',
    ])
  })

  it('returns a single month for a short program', () => {
    expect(programMonthStarts('2026-12-14', 1)).toHaveLength(1)
  })
})

describe('clampProgramMonth', () => {
  const months = programMonthStarts('2026-12-14', 12)
  const monthKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

  it('returns the first day of the target month when inside the program', () => {
    const clamped = clampProgramMonth(months, new Date('2027-02-17T12:00:00'))
    expect(monthKey(clamped)).toBe('2027-02')
    expect(clamped.getDate()).toBe(1)
  })

  it('clamps before the first and after the last program month', () => {
    expect(monthKey(clampProgramMonth(months, new Date('2026-10-01T12:00:00')))).toBe(
      '2026-12',
    )
    expect(monthKey(clampProgramMonth(months, new Date('2027-08-01T12:00:00')))).toBe(
      '2027-03',
    )
  })

  it('falls back to the target month when the program has no months', () => {
    expect(monthKey(clampProgramMonth([], new Date('2027-05-20T12:00:00')))).toBe('2027-05')
  })
})

describe('expandRecurrenceSlots', () => {
  it('repeats weekly from the anchor until duration ends', () => {
    const slots = expandRecurrenceSlots({
      startDateIso: '2026-12-14',
      durationWeeks: 4,
      anchorDate: new Date('2026-12-16T12:00:00'),
      intervalWeeks: 1,
    })

    expect(slots.map((slot) => slot.weekIndex)).toEqual([0, 1, 2, 3])
    expect(slots.every((slot) => slot.dayOfWeek === 2)).toBe(true)
  })

  it('skips every other week for bi-weekly recurrence', () => {
    const slots = expandRecurrenceSlots({
      startDateIso: '2026-12-14',
      durationWeeks: 6,
      anchorDate: new Date('2026-12-16T12:00:00'),
      intervalWeeks: 2,
    })

    expect(slots.map((slot) => slot.weekIndex)).toEqual([0, 2, 4])
  })

  it('returns empty when the anchor is out of range', () => {
    expect(
      expandRecurrenceSlots({
        startDateIso: '2026-12-14',
        durationWeeks: 2,
        anchorDate: new Date('2027-02-01T12:00:00'),
        intervalWeeks: 1,
      }),
    ).toEqual([])
  })
})

describe('drag / drop ids', () => {
  it('round-trips template and day ids', () => {
    expect(parseProgramBuilderDragId(programTemplateDragId('abc'))).toEqual({
      kind: 'template',
      templateId: 'abc',
    })
    expect(parseProgramDayDropId(programDayDropId('2026-12-16'))).toBe('2026-12-16')
    expect(parseProgramDayDropId('nope')).toBeNull()
  })
})

describe('exercise previews', () => {
  it('counts template sets and falls back on the exercise name', () => {
    expect(
      buildTemplateExercisePreviews([
        {
          exercise: { name_fr: 'Squat', name: 'Squat EN' },
          workout_template_sets: [{}, {}, {}],
        },
        {
          exercise: null,
          workout_template_sets: [],
        },
      ]),
    ).toEqual([
      { name: 'Squat', sets: 3 },
      { name: 'Exercice', sets: null },
    ])
  })

  it('lists catalog exercises without series counts', () => {
    expect(buildCatalogExercisePreviews([{ name_fr: 'Pompes' }])).toEqual([
      { name: 'Pompes', sets: null },
    ])
  })
})
