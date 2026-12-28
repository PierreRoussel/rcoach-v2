import { describe, expect, it, vi } from 'vitest'

import type { PlaySubscriptionPurchase } from './play-entitlement.ts'
import { PLAY_TOKEN_LINKED_MESSAGE, verifyPlayPurchaseForUser } from './play-verify.ts'

const NOW = Date.parse('2026-12-28T12:00:00Z')
const INPUT = { userId: 'u1', productId: 'rcoach_premium_monthly', purchaseToken: 'tok' }

function setup(purchase: Partial<PlaySubscriptionPurchase> = {}, applied = true) {
  const calls: string[] = []
  const deps = {
    fetchPurchase: vi.fn(async () => ({
      subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
      acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
      lineItems: [
        {
          productId: 'rcoach_premium_monthly',
          expiryTime: '2027-01-10T12:00:00Z',
          autoRenewingPlan: { autoRenewEnabled: true },
        },
      ],
      ...purchase,
    })),
    apply: vi.fn(async () => {
      calls.push('apply')
      return applied
    }),
    acknowledge: vi.fn(async () => {
      calls.push('acknowledge')
    }),
    now: () => NOW,
    log: vi.fn(),
  }
  return { deps, calls }
}

describe('verifyPlayPurchaseForUser', () => {
  it('active puis confirme l’achat, en transmettant le token remplacé', async () => {
    const { deps, calls } = setup({ linkedPurchaseToken: 'ancien' })
    await verifyPlayPurchaseForUser(INPUT, deps)
    expect(calls).toEqual(['apply', 'acknowledge'])
    expect(deps.apply).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        status: 'active',
        purchaseToken: 'tok',
        linkedPurchaseToken: 'ancien',
      }),
    )
  })

  it('ne confirme pas un achat déjà confirmé', async () => {
    const { deps } = setup({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' })
    await verifyPlayPurchaseForUser(INPUT, deps)
    expect(deps.acknowledge).not.toHaveBeenCalled()
  })

  it('token lié à un autre compte : refus clair, sans confirmation', async () => {
    const { deps } = setup({}, false)
    await expect(verifyPlayPurchaseForUser(INPUT, deps)).rejects.toMatchObject({
      status: 409,
      message: PLAY_TOKEN_LINKED_MESSAGE,
    })
    expect(deps.acknowledge).not.toHaveBeenCalled()
  })

  it.each([
    ['PENDING', 409],
    ['EXPIRED', 400],
    ['ON_HOLD', 400],
    ['PAUSED', 400],
    ['UNSPECIFIED', 502],
  ])('%s : rien n’est enregistré ni confirmé', async (state, status) => {
    const { deps, calls } = setup({ subscriptionState: `SUBSCRIPTION_STATE_${state}` })
    await expect(verifyPlayPurchaseForUser(INPUT, deps)).rejects.toMatchObject({ status })
    expect(calls).toEqual([])
  })

  it('refuse un produit différent de celui acheté', async () => {
    const { deps, calls } = setup()
    await expect(
      verifyPlayPurchaseForUser({ ...INPUT, productId: 'rcoach_premium_annual' }, deps),
    ).rejects.toMatchObject({ status: 400 })
    expect(calls).toEqual([])
  })

  it('confirmation en échec : une nouvelle tentative, Premium conservé', async () => {
    const { deps } = setup()
    deps.acknowledge.mockRejectedValue(new Error('503'))
    await expect(verifyPlayPurchaseForUser(INPUT, deps)).resolves.toBeUndefined()
    expect(deps.acknowledge).toHaveBeenCalledTimes(2)
    expect(deps.log).toHaveBeenCalled()
  })
})
