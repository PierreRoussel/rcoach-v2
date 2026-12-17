import { describe, expect, it } from 'vitest'

import {
  clampWorkoutEndedAt,
  lastCompletedSetAt,
  suggestedEndForLongWorkout,
} from './workout-end-time'

describe('heure de fin de séance (RS-P2-02)', () => {
  it('borne la fin entre le début et +24 h', () => {
    expect(clampWorkoutEndedAt('2026-12-16T10:00:00.000Z', '2026-12-16T09:00:00.000Z')).toBe(
      '2026-12-16T10:00:00.000Z',
    )
    expect(clampWorkoutEndedAt('2026-12-16T10:00:00.000Z', '2026-12-18T10:00:00.000Z')).toBe(
      '2026-12-17T10:00:00.000Z',
    )
    expect(clampWorkoutEndedAt('2026-12-16T10:00:00.000Z', '2026-12-16T11:00:00.000Z')).toBe(
      '2026-12-16T11:00:00.000Z',
    )
  })

  it('propose la dernière série au-delà de 4 h seulement', () => {
    const last = lastCompletedSetAt([
      { sets: [{ completedAt: '2026-12-16T10:40:00Z' }, { completedAt: null }] },
      { sets: [{ completedAt: '2026-12-16T11:05:00Z' }] },
    ])
    expect(last).toBe('2026-12-16T11:05:00Z')
    expect(suggestedEndForLongWorkout('2026-12-16T10:00:00Z', '2026-12-16T19:00:00Z', last)).toBe(last)
    expect(suggestedEndForLongWorkout('2026-12-16T10:00:00Z', '2026-12-16T12:00:00Z', last)).toBeNull()
    expect(suggestedEndForLongWorkout('2026-12-16T10:00:00Z', '2026-12-16T19:00:00Z', null)).toBeNull()
  })
})
