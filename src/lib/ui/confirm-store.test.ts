import { describe, expect, it } from 'vitest'

import { requestConfirm, useConfirmStore } from './confirm-store'

describe('requestConfirm (P2-08)', () => {
  it('résout selon le choix de l’utilisateur', async () => {
    const pending = requestConfirm({ description: 'Sûr ?' })
    expect(useConfirmStore.getState().request?.description).toBe('Sûr ?')
    useConfirmStore.getState().settle(true)
    await expect(pending).resolves.toBe(true)
    expect(useConfirmStore.getState().request).toBeNull()
  })

  it('une nouvelle demande refuse la précédente', async () => {
    const first = requestConfirm({ description: 'A' })
    const second = requestConfirm({ description: 'B' })
    await expect(first).resolves.toBe(false)
    useConfirmStore.getState().settle(false)
    await expect(second).resolves.toBe(false)
  })
})
