import { describe, expect, it } from 'vitest'

import type { Program } from '@/lib/graphql/operations'
import { coachProgramOccurrences, earliestOccurrence } from '@/lib/schedule/coach-plan-occurrences'

const program = {
  id: 'p1',
  name: 'Force',
  description: null,
  is_template: false,
  created_at: '',
  start_date: '2026-12-14',
  program_days: [],
  program_sessions: [
    { id: 's-mon', week_index: 0, day_of_week: 0, workout_template_id: null, sort_order: 0, template_snapshot: null, time_local: null },
    { id: 's-wed', week_index: 0, day_of_week: 2, workout_template_id: null, sort_order: 0, template_snapshot: null, time_local: '18:00' },
    { id: 's-next', week_index: 1, day_of_week: 2, workout_template_id: null, sort_order: 0, template_snapshot: null, time_local: null },
  ],
} as unknown as Program

describe('coachProgramOccurrences (P1-04)', () => {
  it('lists coach sessions of the range with their program link', () => {
    const today = new Date(2026, 11, 16)
    const result = coachProgramOccurrences([program], today, today)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      date: '2026-12-16',
      sessionId: 'coach:s-wed',
      timeLocal: '18:00',
      coachProgram: { program: { id: 'p1' }, session: { id: 's-wed' } },
    })
  })

  it('skips done sessions', () => {
    const result = coachProgramOccurrences(
      [program],
      new Date(2026, 11, 14),
      new Date(2026, 11, 31),
      new Set(['s-wed']),
    )
    expect(result.map((item) => item.sessionId)).toEqual(['coach:s-mon', 'coach:s-next'])
  })

  it('earliestOccurrence picks the closest date', () => {
    const [mon, , next] = coachProgramOccurrences([program], new Date(2026, 11, 14), new Date(2026, 11, 31))
    expect(earliestOccurrence(null, next, mon)?.sessionId).toBe('coach:s-mon')
    expect(earliestOccurrence(null, undefined)).toBeNull()
  })
})
