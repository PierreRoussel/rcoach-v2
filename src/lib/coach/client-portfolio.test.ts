import { describe, expect, it } from 'vitest'

import { buildPortfolioRows, summarizePortfolio } from '@/lib/coach/client-portfolio'

const now = new Date('2026-06-20T12:00:00')
const w = (user_id: string, iso: string) => ({
  id: `${user_id}-${iso}`,
  user_id,
  started_at: iso,
  workout_exercises: [],
})

describe('client-portfolio', () => {
  it('sorts clients who drop out first', () => {
    const rows = buildPortfolioRows(
      [
        { athleteId: 'a', label: 'Alice', email: null },
        { athleteId: 'b', label: 'Bob', email: null },
      ],
      {
        workouts: [w('a', '2026-06-19T18:00:00'), w('a', '2026-06-16T18:00:00'), w('b', '2026-05-20T18:00:00')],
        meal_log_entries: [{ user_id: 'a', logged_date: '2026-06-19' }],
        programs: [],
      },
      now,
    )
    expect(rows.map((r) => r.label)).toEqual(['Bob', 'Alice'])
    expect(rows[1]).toMatchObject({ sessionsLast7Days: 2, dietDaysLast7: 1 })
    expect(rows[1].weeklySessions).toHaveLength(8)
    expect(summarizePortfolio(rows)).toMatchObject({ total: 2, risk: 1, ok: 1 })
  })
})
