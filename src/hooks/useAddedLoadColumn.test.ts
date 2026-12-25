import { expect, it } from 'vitest'

import { clearAddedLoad } from '@/hooks/useAddedLoadColumn'

it('retire le lest des séries à faire, garde celui des séries validées', () => {
  const done = { weightKg: 20, reps: 5, completedAt: '2026-12-25T10:00:00Z' }
  const open = { weightKg: 20, reps: 5, completedAt: null }
  expect(clearAddedLoad([done, open])).toEqual([done, { ...open, weightKg: null }])
})
