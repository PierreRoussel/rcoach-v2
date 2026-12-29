/** Le détail d'une séance d'un autre sport n'appartient qu'à la personne. */
import { describe, expect, it } from 'vitest'

import { canInsert, canUpdate, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'

const db: FixtureDb = {
  workouts: [
    { id: 'w1', user_id: 'owner' },
    { id: 'w2', user_id: 'other' },
  ],
  workout_activities: [{ id: 'a1', workout_id: 'w1', user_id: 'owner', sport_key: 'running' }],
}
const input = { id: 'n', sport_key: 'running', format: 'distance', moving_seconds: 60 }

describe('workout_activities permissions', () => {
  it('refuse d’écrire sur la séance d’un autre', () => {
    expect(canInsert(db, 'workout_activities', { ...input, workout_id: 'w1' }, 'owner')).toBe(true)
    expect(canInsert(db, 'workout_activities', { ...input, workout_id: 'w2' }, 'owner')).toBe(false)
  })
  it('modification : la personne seulement, jamais la séance rattachée', () => {
    const row = db.workout_activities![0]!
    expect(canUpdate(db, 'workout_activities', row, { distance_m: 1 }, 'owner')).toBe(true)
    expect(canUpdate(db, 'workout_activities', row, { distance_m: 1 }, 'other')).toBe(false)
    expect(canUpdate(db, 'workout_activities', row, { workout_id: 'w2' }, 'owner')).toBe(false)
  })
})
