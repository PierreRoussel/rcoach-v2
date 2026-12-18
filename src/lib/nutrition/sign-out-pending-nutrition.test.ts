import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/nutrition-sync-queue', () => ({ summarizeNutritionSync: vi.fn() }))

import {
  confirmSignOutWithPendingNutrition,
  pendingNutritionSignOutMessage,
} from '@/lib/nutrition/sign-out-pending-nutrition'

function deps(counts: number[], overrides: Record<string, unknown> = {}) {
  const queue = [...counts]
  return {
    userId: 'u1',
    countPending: vi.fn(async () => queue.shift() ?? 0),
    confirm: vi.fn(async () => false),
    sync: vi.fn(async () => undefined),
    isOnline: () => true,
    notify: { success: vi.fn(), error: vi.fn() },
    ...overrides,
  }
}

describe('confirmSignOutWithPendingNutrition', () => {
  it('laisse se déconnecter sans question quand rien n’est en attente', async () => {
    const d = deps([0])
    await expect(confirmSignOutWithPendingNutrition(d)).resolves.toBe(true)
    expect(d.confirm).not.toHaveBeenCalled()
  })

  it('demande confirmation avec le nombre de modifications', async () => {
    const d = deps([3], { confirm: vi.fn(async () => true) })
    await expect(confirmSignOutWithPendingNutrition(d)).resolves.toBe(true)
    expect(d.confirm).toHaveBeenCalledWith(3)
    expect(d.sync).not.toHaveBeenCalled()
  })

  it('« Synchroniser d’abord » envoie la file et garde la session', async () => {
    const d = deps([2, 0])
    await expect(confirmSignOutWithPendingNutrition(d)).resolves.toBe(false)
    expect(d.sync).toHaveBeenCalledOnce()
    expect(d.notify.success).toHaveBeenCalled()
  })

  it('signale ce qui n’a pas pu partir', async () => {
    const d = deps([2, 1])
    await expect(confirmSignOutWithPendingNutrition(d)).resolves.toBe(false)
    expect(d.notify.error).toHaveBeenCalledWith(expect.stringMatching(/^1 modification n’a pas pu/))
  })

  it('hors ligne : ne tente pas l’envoi', async () => {
    const d = deps([1], { isOnline: () => false })
    await expect(confirmSignOutWithPendingNutrition(d)).resolves.toBe(false)
    expect(d.sync).not.toHaveBeenCalled()
    expect(d.notify.error).toHaveBeenCalledWith(expect.stringMatching(/^Hors ligne/))
  })

  it('accorde le message', () => {
    expect(pendingNutritionSignOutMessage(1)).toMatch(/^Une modification/)
    expect(pendingNutritionSignOutMessage(4)).toMatch(/^4 modifications/)
  })
})
