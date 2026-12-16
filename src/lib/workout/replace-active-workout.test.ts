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

  it('utilise la confirmation in-app par défaut (P2-08)', async () => {
    const { useConfirmStore } = await import('@/lib/ui/confirm-store')
    useActiveWorkoutStore.setState({ startedAt: new Date().toISOString() })
    const pending = confirmReplaceActiveWorkout()
    await Promise.resolve()
    expect(useConfirmStore.getState().request?.title).toBe('Séance en cours')
    useConfirmStore.getState().settle(true)
    await expect(pending).resolves.toBe(true)
    expect(cancelWorkout).toHaveBeenCalledOnce()
  })
})

describe('confirmSignOutWithActiveWorkout (RS-P2-04)', () => {
  it('ne demande rien sans séance, demande sinon', async () => {
    const { confirmSignOutWithActiveWorkout } = await import('@/lib/workout/replace-active-workout')
    useActiveWorkoutStore.setState({ startedAt: null })
    const confirm = vi.fn(() => false)
    await expect(confirmSignOutWithActiveWorkout(confirm)).resolves.toBe(true)
    expect(confirm).not.toHaveBeenCalled()
    useActiveWorkoutStore.setState({ startedAt: new Date().toISOString() })
    await expect(confirmSignOutWithActiveWorkout(confirm)).resolves.toBe(false)
    await expect(confirmSignOutWithActiveWorkout(() => true)).resolves.toBe(true)
  })
})
