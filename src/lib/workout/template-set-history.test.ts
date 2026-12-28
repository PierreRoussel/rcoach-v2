import { expect, it } from 'vitest'

import { line, workout } from '@/lib/stats/workout-fixture'
import {
  buildExerciseSetHistoryFromWorkouts,
  getLastSetSummary,
  historyLineKeys,
} from '@/lib/workout/template-set-history'

it('note le lest d’un exercice au poids du corps avec un « + »', () => {
  const lines = [{ exerciseId: 'Pull Up', equipment: 'bodyweight' }]
  const history = buildExerciseSetHistoryFromWorkouts(lines, [
    workout('2026-12-20T10:00:00Z', line('Pull Up', [[5, 20], 8])),
  ])
  const [key] = historyLineKeys(lines)
  expect(getLastSetSummary(history, key, 0)).toBe('5 × +20 kg')
  expect(getLastSetSummary(history, key, 1)).toBe('8 reps')
})

it('séance libre : une séance allégée ne sert jamais de référence', () => {
  const workout = (started_at: string, weight_kg: number, adjustment: { level: string } | null) => ({
    started_at, adjustment,
    workout_exercises: [{ equipment: 'barbell', exercise: { id: 'squat' }, sets: [{ set_index: 0, weight_kg, reps: 5, set_type: 'normal', rpe: null }] }],
  })
  const history = buildExerciseSetHistoryFromWorkouts(
    [{ exerciseId: 'squat', equipment: 'barbell' }],
    [workout('2026-12-20T10:00:00Z', 80, { level: 'light' }), workout('2026-12-10T10:00:00Z', 100, null)],
  )
  expect([...history.values()][0]!.get(0)).toContain('100')
})
