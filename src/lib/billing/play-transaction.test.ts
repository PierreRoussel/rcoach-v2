import { describe, expect, it, vi } from 'vitest'

import {
  shouldResyncPlaySubscription,
  verifyAndFinishPlayTransaction,
} from '@/lib/billing/play-transaction'

function transaction(overrides = {}) {
  return {
    products: [{ id: 'rcoach_premium_monthly' }],
    nativePurchase: { purchaseToken: 'tok' },
    finish: vi.fn(async () => {}),
    ...overrides,
  }
}

describe('verifyAndFinishPlayTransaction', () => {
  it('clôt la transaction après vérification', async () => {
    const tx = transaction()
    const verify = vi.fn(async () => {
      expect(tx.finish).not.toHaveBeenCalled()
    })
    expect(await verifyAndFinishPlayTransaction(tx, 'jwt', verify)).toBe(true)
    expect(verify).toHaveBeenCalledWith('jwt', {
      productId: 'rcoach_premium_monthly',
      purchaseToken: 'tok',
    })
    expect(tx.finish).toHaveBeenCalledOnce()
  })

  it.each([
    ['sans session', {}, null],
    ['sans token d’achat', { nativePurchase: undefined }, 'jwt'],
    ['produit inconnu', { products: [{ id: 'autre' }] }, 'jwt'],
  ])('%s : ni vérifiée ni close', async (_label, overrides, accessToken) => {
    const tx = transaction(overrides)
    const verify = vi.fn(async () => {})
    expect(await verifyAndFinishPlayTransaction(tx, accessToken, verify)).toBe(false)
    expect(verify).not.toHaveBeenCalled()
    expect(tx.finish).not.toHaveBeenCalled()
  })

  it('vérification refusée : erreur transmise, transaction non close', async () => {
    const tx = transaction()
    await expect(
      verifyAndFinishPlayTransaction(tx, 'jwt', async () => {
        throw new Error('déjà lié')
      }),
    ).rejects.toThrow('déjà lié')
    expect(tx.finish).not.toHaveBeenCalled()
  })
})

describe('shouldResyncPlaySubscription', () => {
  const now = Date.parse('2026-12-28T12:00:00Z')
  it.each([
    ['play', '2026-12-29T10:00:00Z', true],
    ['play', '2026-12-01T10:00:00Z', true],
    ['play', null, true],
    ['play', '2027-02-01T10:00:00Z', false],
    ['stripe', '2026-12-01T10:00:00Z', false],
    ['none', null, false],
  ])('%s échéance %s → %s', (provider, current_period_end, expected) => {
    expect(shouldResyncPlaySubscription({ provider, current_period_end }, now)).toBe(expected)
  })
})
