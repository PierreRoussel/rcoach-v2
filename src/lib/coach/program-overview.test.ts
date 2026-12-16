import { describe, expect, it } from 'vitest'

import {
  buildProgramOverview,
  buildProgramOverviewItem,
  formatProgramPeriod,
  programEndDate,
  resolveProgramOverviewStatus,
} from '@/lib/coach/program-overview'
import type { Program } from '@/lib/graphql/operations'

function program(overrides: Partial<Program>): Program {
  return {
    id: 'p1',
    name: 'Force',
    description: null,
    is_template: false,
    created_at: '2026-01-01T00:00:00Z',
    athlete_id: 'a1',
    athlete: { id: 'a1', display_name: 'Léa' },
    duration_weeks: 4,
    start_date: '2026-12-01',
    status: 'active',
    program_days: [],
    program_sessions: [
      { id: 's1', week_index: 0, day_of_week: 0 },
      { id: 's2', week_index: 0, day_of_week: 2 },
      { id: 's3', week_index: 1, day_of_week: 0 },
      { id: 's4', week_index: 1, day_of_week: 2 },
    ] as Program['program_sessions'],
    ...overrides,
  }
}

describe('program overview', () => {
  it('calcule la date de fin incluse', () => {
    expect(programEndDate('2026-12-01', 4)).toBe('2026-12-28')
  })

  it('résout le statut selon client, statut et dates', () => {
    expect(resolveProgramOverviewStatus(program({}), '2026-12-16')).toBe('active')
    expect(resolveProgramOverviewStatus(program({}), '2026-11-20')).toBe('upcoming')
    expect(resolveProgramOverviewStatus(program({}), '2027-01-02')).toBe('finished')
    expect(resolveProgramOverviewStatus(program({ athlete_id: null }), '2026-12-16')).toBe('draft')
    expect(resolveProgramOverviewStatus(program({ status: 'completed' }), '2026-12-16')).toBe('finished')
    expect(resolveProgramOverviewStatus(program({ is_template: true }), '2026-12-16')).toBe('legacy')
  })

  it('compte chaque séance réalisée une seule fois et la semaine courante', () => {
    const item = buildProgramOverviewItem(
      program({}),
      [
        { coach_program_id: 'p1', program_session_id: 's1' },
        { coach_program_id: 'p1', program_session_id: 's1' },
        { coach_program_id: 'p1', program_session_id: 's2' },
        { coach_program_id: 'p2', program_session_id: 's3' },
        { coach_program_id: 'p1', program_session_id: 'inconnue' },
      ],
      '2026-12-16',
    )
    expect(item.doneSessions).toBe(2)
    expect(item.totalSessions).toBe(4)
    expect(item.percent).toBe(50)
    expect(item.currentWeek).toBe(3)
    expect(item.clientName).toBe('Léa')
  })

  it('répartit attribués, brouillons et terminés', () => {
    const overview = buildProgramOverview(
      [
        program({ id: 'a', athlete: { id: 'a1', display_name: 'Zoé' } }),
        program({ id: 'b', start_date: '2026-12-20', athlete_id: 'a2', athlete: { id: 'a2', display_name: 'Adam' } }),
        program({ id: 'c', athlete_id: null, athlete: null, status: 'draft' }),
        program({ id: 'd', start_date: '2026-10-01' }),
        program({ id: 'e', is_template: true }),
      ],
      [],
      '2026-12-16',
    )
    expect(overview.assigned.map((item) => item.program.id)).toEqual(['a', 'b'])
    expect(overview.unassigned.map((item) => item.program.id)).toEqual(['c', 'e'])
    expect(overview.finished.map((item) => item.program.id)).toEqual(['d'])
    expect(overview.clientCount).toBe(2)
  })

  it('formate la période en français', () => {
    expect(formatProgramPeriod('2026-12-01', '2026-12-28')).toBe('1 déc. → 28 déc.')
    expect(formatProgramPeriod(null, null)).toBeNull()
  })
})
