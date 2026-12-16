import { describe, expect, it } from 'vitest'

import type { WorkoutSummary } from '@/lib/graphql/operations'
import {
  recentHeartRateRowsToHistory,
  draftToRecapInput,
  parsePgIntArray,
  summaryToRecapInput,
  toPgIntArray,
} from '@/lib/workout/recap-input'

describe('recap-input', () => {
  it('lit les tableaux Postgres sous les deux formes', () => {
    expect(parsePgIntArray([1, 2, 3])).toEqual([1, 2, 3])
    expect(parsePgIntArray('{5,25,17}')).toEqual([5, 25, 17])
    expect(parsePgIntArray('{}')).toEqual([])
    expect(parsePgIntArray(null)).toEqual([])
    expect(toPgIntArray([1.4, 2])).toBe('{1,2}')
  })

  it('rattache completed_at aux séries relues en base', () => {
    const workout: WorkoutSummary = {
      id: 'w',
      title: 'Push',
      started_at: '2026-12-15T17:00:00.000Z',
      ended_at: '2026-12-15T18:00:00.000Z',
      workout_template_id: 't1',
      workout_exercises: [
        {
          id: 'we1',
          equipment: 'barbell',
          exercise: {
            id: 'bench',
            name: 'Bench press',
            name_fr: 'Développé couché',
            muscle_group: 'chest',
            equipment: 'barbell',
          },
          sets: [{ set_index: 0, weight_kg: 80, reps: 5, set_type: 'normal', rpe: null }],
        },
      ],
    }
    const input = summaryToRecapInput(
      { ...workout, session_mode: 'emom' },
      new Map([['we1:0', '2026-12-15T17:05:00.000Z']]),
    )
    expect(input.templateId).toBe('t1')
    expect(input.sessionMode).toBe('emom')
    expect(input.exercises[0].name).toBe('Développé couché')
    expect(input.exercises[0].sets[0].completedAt).toBe('2026-12-15T17:05:00.000Z')
  })

  it('convertit le brouillon de séance active', () => {
    const input = draftToRecapInput({
      title: 'Jambes',
      startedAt: 'a',
      endedAt: 'b',
      exercises: [
        {
          exerciseId: 'squat',
          exerciseName: 'Squat',
          equipment: 'barbell',
          sets: [{ weightKg: 100, reps: 5, completedAt: 'c', durationSeconds: null }],
        },
      ],
    })
    expect(input.exercises[0].sets[0]).toMatchObject({ weightKg: 100, reps: 5, completedAt: 'c' })
    expect(input.exercises[0].key).toContain('squat')
  })
})

describe('recentHeartRateRowsToHistory', () => {
  it('mappe les lignes workout_heart_rate et ignore celles sans séance', () => {
    expect(
      recentHeartRateRowsToHistory([
        { workout_id: 'w1', per_minute: '{120,130}', workout: { started_at: '2026-12-01T10:00:00Z' } },
        { workout_id: 'w2', per_minute: [140], workout: null },
      ]),
    ).toEqual([{ workoutId: 'w1', startedAt: '2026-12-01T10:00:00Z', perMinute: [120, 130] }])
  })

  it('reprend la FC max figée à la séance (P1-08)', () => {
    expect(
      recentHeartRateRowsToHistory([
        { workout_id: 'w1', per_minute: [120], reference_max_bpm: 192, workout: { started_at: '2026-12-01T10:00:00Z' } },
      ])[0]?.maxHeartRate,
    ).toBe(192)
  })
})
