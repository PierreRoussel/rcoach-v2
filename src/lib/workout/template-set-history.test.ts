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
