import { describe, expect, it } from 'vitest'

import {
  computeSetsPerFortnight,
  computeTonnageTimeline,
  computeWeeklyMuscleGroups,
  setCountFromSnapshot,
  tonnageFromSnapshot,
} from '@/lib/coach/program-analytics'
import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import type { ProgramSessionRecord } from '@/lib/coach/program-builder'

function snapshot(
  overrides?: Partial<ProgramTemplateSnapshot>,
): ProgramTemplateSnapshot {
  return {
    version: 1,
    templateId: 'tpl-1',
    name: 'Push',
    defaultRestSeconds: 90,
    sessionMode: 'circuit',
    emomIntervalSeconds: null,
    emomTotalMinutes: null,
    capturedAt: '2026-01-01T00:00:00.000Z',
    exercises: [
      {
        exerciseId: 'ex-1',
        exerciseName: 'Bench',
        muscleGroup: 'chest',
        equipment: 'Barbell',
        sets: [
          {
            setType: 'normal',
            weightKg: 80,
            reps: 10,
            restSeconds: 90,
            durationSeconds: null,
            targetRpe: 8,
          },
          {
            setType: 'warmup',
            weightKg: 40,
            reps: 12,
            restSeconds: 90,
            durationSeconds: null,
            targetRpe: null,
          },
        ],
      },
    ],
    ...overrides,
  }
}

function session(
  overrides: Partial<ProgramSessionRecord> & Pick<ProgramSessionRecord, 'id'>,
): ProgramSessionRecord {
  return {
    week_index: 0,
    day_of_week: 0,
    workout_template_id: 'tpl-1',
    sort_order: 0,
    template_snapshot: snapshot(),
    ...overrides,
  }
}

describe('program-analytics', () => {
  it('ignores warmup sets for tonnage and set counts', () => {
    const snap = snapshot()
    expect(setCountFromSnapshot(snap)).toBe(1)
    expect(tonnageFromSnapshot(snap)).toBe(800)
  })

  it('aggregates muscle groups by week', () => {
    const rows = computeWeeklyMuscleGroups([
      session({ id: 's1', week_index: 0 }),
      session({ id: 's2', week_index: 1 }),
    ])

    expect(rows).toHaveLength(2)
    expect(rows[0]?.chest).toBe(1)
    expect(rows[1]?.chest).toBe(1)
  })

  it('merges planned and realized sets per fortnight', () => {
    const sessions = [
      session({ id: 'ps-1', week_index: 0 }),
      session({ id: 'ps-2', week_index: 1 }),
    ]

    const rows = computeSetsPerFortnight(sessions, [
      {
        program_session_id: 'ps-1',
        started_at: '2026-01-01T10:00:00.000Z',
        workout_exercises: [
          {
            exercise: { muscle_group: 'chest' },
            sets: [
              { weight_kg: 80, reps: 8, set_type: 'normal' },
              { weight_kg: 82, reps: 8, set_type: 'normal' },
            ],
          },
        ],
      },
    ])

    expect(rows[0]).toMatchObject({
      periodIndex: 0,
      plannedSets: 2,
      realizedSets: 2,
    })
  })

  it('builds tonnage timeline with planned and realized', () => {
    const sessions = [session({ id: 'ps-1', week_index: 0 })]
    const rows = computeTonnageTimeline(sessions, [
      {
        program_session_id: 'ps-1',
        started_at: '2026-01-02T10:00:00.000Z',
        workout_exercises: [
          {
            exercise: { muscle_group: 'chest' },
            sets: [{ weight_kg: 80, reps: 5, set_type: 'normal' }],
          },
        ],
      },
    ])

    expect(rows[0]).toMatchObject({
      plannedTonnage: 800,
      realizedTonnage: 400,
    })
  })
})