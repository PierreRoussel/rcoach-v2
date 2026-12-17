import { describe, expect, it } from 'vitest'

import { classifyProgramSessions, pickVisibleSessions } from '@/lib/coach/athlete-program-sessions'

// Lundi 14 décembre 2026 ; « aujourd'hui » = mercredi 16.
const START = '2026-12-14'
const NOW = new Date(2026, 11, 16, 15)
const sessions = [
  { id: 'mon', week_index: 0, day_of_week: 0 },
  { id: 'tue', week_index: 0, day_of_week: 1 },
  { id: 'wed', week_index: 0, day_of_week: 2 },
  { id: 'fri', week_index: 0, day_of_week: 4 },
]

describe('classifyProgramSessions (P1-01)', () => {
  it('marks done, missed, today and upcoming sessions', () => {
    const result = classifyProgramSessions(START, sessions, new Set(['mon', 'wed']), NOW)
    expect(Object.fromEntries(result.map((item) => [item.session.id, item.status]))).toEqual({
      mon: 'done',
      tue: 'missed',
      wed: 'done',
      fri: 'upcoming',
    })
  })

  it('a session done today is no longer startable', () => {
    const [today] = classifyProgramSessions(START, [sessions[2]!], new Set(['wed']), NOW)
    expect(today!.status).toBe('done')
  })

  it('keeps recent missed sessions visible', () => {
    const classified = classifyProgramSessions(START, sessions, new Set(), NOW)
    expect(pickVisibleSessions(classified, NOW).map((item) => item.status)).toEqual([
      'missed',
      'missed',
      'today',
      'upcoming',
    ])
  })
})
