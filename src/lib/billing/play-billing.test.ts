import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const verifyPlayPurchase = vi.fn()
vi.mock('@/lib/billing/billing-api', () => ({ verifyPlayPurchase }))

type Approved = (transaction: unknown) => Promise<void>

function stubStore(transactions: unknown[]) {
  let approved: Approved = async () => {}
  const when = {
    approved: (callback: Approved) => {
      approved = callback
      return when
    },
  }
  const store = {
    register: vi.fn(),
    when: () => when,
    error: vi.fn(),
    initialize: vi.fn(async () => {}),
    ready: vi.fn(),
    update: vi.fn(async () => {}),
    get: () => ({ getOffer: () => ({ id: 'offre' }) }),
    order: vi.fn(async () => {
      await approved(transactions[0])
    }),
    restorePurchases: vi.fn(async () => undefined),
    localTransactions: transactions,
  }
  vi.stubGlobal('window', {
    setTimeout,
    clearTimeout,
    CdvPurchase: {
      store,
      Platform: { GOOGLE_PLAY: 'google_play' },
      ProductType: { PAID_SUBSCRIPTION: 'paid subscription' },
    },
  })
  return store
}

function transaction(isPending = false) {
  return {
    products: [{ id: 'rcoach_premium_annual' }],
    nativePurchase: { purchaseToken: 'tok' },
    isPending,
    finish: vi.fn(async () => {}),
  }
}

beforeEach(() => {
  vi.resetModules()
  verifyPlayPurchase.mockReset().mockResolvedValue(undefined)
})
afterEach(() => vi.unstubAllGlobals())

describe('play-billing', () => {
  it('achat : vérifié puis clos', async () => {
    const tx = transaction()
    stubStore([tx])
    const { purchasePlaySubscription } = await import('@/lib/billing/play-billing')
    await purchasePlaySubscription('jwt', 'annual')
    expect(verifyPlayPurchase).toHaveBeenCalledOnce()
    expect(tx.finish).toHaveBeenCalledOnce()
  })

  it('achat refusé par le serveur : message transmis, transaction non close', async () => {
    const tx = transaction()
    stubStore([tx])
    verifyPlayPurchase.mockRejectedValue(new Error('déjà lié à un autre compte'))
    const { purchasePlaySubscription } = await import('@/lib/billing/play-billing')
    await expect(purchasePlaySubscription('jwt', 'annual')).rejects.toThrow('déjà lié')
    expect(tx.finish).not.toHaveBeenCalled()
  })

  it('restauration : relit les achats et peut être relancée', async () => {
    const store = stubStore([transaction()])
    const { restorePlayPurchases } = await import('@/lib/billing/play-billing')
    await restorePlayPurchases('jwt')
    await restorePlayPurchases('jwt')
    expect(store.restorePurchases).toHaveBeenCalledTimes(2)
    expect(verifyPlayPurchase).toHaveBeenCalledTimes(2)
  })

  it('restauration sans achat, ou paiement en attente : message clair', async () => {
    const pending = transaction(true)
    stubStore([pending])
    const { restorePlayPurchases } = await import('@/lib/billing/play-billing')
    await expect(restorePlayPurchases('jwt')).rejects.toThrow('Aucun abonnement Google Play')
    expect(pending.finish).not.toHaveBeenCalled()
  })
})
