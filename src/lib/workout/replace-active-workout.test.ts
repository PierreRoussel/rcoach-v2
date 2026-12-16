import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'

describe('confirmReplaceActiveWorkout', () => {
  const cancelWorkout = vi.fn(async () => {})

  beforeEach(() => {
    cancelWorkout.mockClear()
    useActiveWorkoutStore.setState({ startedAt: null, cancelWorkout })
  })

  it('autorise sans confirmation quand aucune séance n’est en cours', async () => {
    const confirm = vi.fn(() => false)
    await expect(confirmReplaceActiveWorkout(confirm)).resolves.toBe(true)
    expect(confirm).not.toHaveBeenCalled()
    expect(cancelWorkout).not.toHaveBeenCalled()
  })

  it('ne touche pas à la séance en cours si l’utilisateur refuse', async () => {
    useActiveWorkoutStore.setState({ startedAt: new Date().toISOString() })
    await expect(confirmReplaceActiveWorkout(() => false)).resolves.toBe(false)
    expect(cancelWorkout).not.toHaveBeenCalled()
  })

  it('abandonne la séance en cours si l’utilisateur confirme', async () => {
    useActiveWorkoutStore.setState({ startedAt: new Date().toISOString() })
    await expect(confirmReplaceActiveWorkout(() => true)).resolves.toBe(true)
    expect(cancelWorkout).toHaveBeenCalledOnce()
  })
})
