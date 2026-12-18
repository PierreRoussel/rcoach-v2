import { describe, expect, it } from 'vitest'

import {
  buildE2eProgram,
  buildE2eSnapshot,
  isE2eProgramScheduledOn,
  mondayOf,
  nhostServiceUrl,
  programDayOfWeek,
} from '../../../scripts/lib/e2e-coach-seed.mjs'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { scheduledDateForSession } from '@/lib/coach/program-builder'

describe('e2e coach seed helpers (P0-08)', () => {
  it('schedules the seeded session today', () => {
    const today = new Date(2026, 11, 16, 9) // mercredi
    const program = buildE2eProgram({
      coachId: 'c',
      athleteId: 'a',
      today,
      snapshot: {},
    })
    expect(program.start_date).toBe(mondayOf(today))
    const session = program.program_sessions.data[0]!
    const date = scheduledDateForSession(program.start_date, session.week_index, session.day_of_week)
    expect(date?.toDateString()).toBe(today.toDateString())
    expect(programDayOfWeek(today)).toBe(2)
  })

  it('detects a stale seed (session no longer scheduled today)', () => {
    const seededOn = new Date(2026, 11, 16, 9) // mercredi
    const program = buildE2eProgram({ coachId: 'c', athleteId: 'a', today: seededOn, snapshot: {} })
    const fetched = { start_date: program.start_date, program_sessions: program.program_sessions.data }
    expect(isE2eProgramScheduledOn(fetched, new Date(2026, 11, 16, 23))).toBe(true)
    expect(isE2eProgramScheduledOn(fetched, new Date(2026, 11, 17, 8))).toBe(false)
    expect(isE2eProgramScheduledOn(null, seededOn)).toBe(false)
    expect(isE2eProgramScheduledOn({ start_date: program.start_date, program_sessions: [] }, seededOn)).toBe(false)
  })

  it('builds a snapshot the app can parse', () => {
    const snapshot = buildE2eSnapshot({
      templateId: 'tpl',
      exercise: { id: 'ex', name: 'Squat' },
      capturedAt: '2026-12-16T00:00:00.000Z',
    })
    expect(parseProgramTemplateSnapshot(snapshot)).not.toBeNull()
  })

  it('links the program session to its workout template (NOT NULL)', () => {
    const snapshot = buildE2eSnapshot({
      templateId: 'tpl',
      exercise: { id: 'ex', name: 'Squat' },
      capturedAt: '2026-12-16T00:00:00.000Z',
    })
    const program = buildE2eProgram({ coachId: 'c', athleteId: 'a', today: new Date(), snapshot })
    expect(program.program_sessions.data[0]?.workout_template_id).toBe('tpl')
  })

  it('builds Nhost service URLs', () => {
    expect(nhostServiceUrl('graphql', 'abc', 'eu-central-1')).toBe(
      'https://abc.graphql.eu-central-1.nhost.run/v1',
    )
  })
})
