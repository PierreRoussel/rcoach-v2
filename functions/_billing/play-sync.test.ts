import { describe, expect, it, vi } from 'vitest'

import type { PlaySubscriptionPurchase } from './play-entitlement.ts'
import type { PlaySubscriptionPatch, PlaySubscriptionRow } from './play-subscription.ts'
import { PLAY_SYNC_BATCH, syncPlaySubscriptions } from './play-sync.ts'

const NOW = Date.parse('2026-12-28T12:00:00Z')

function row(token: string): PlaySubscriptionRow {
  return { user_id: `u-${token}`, provider_ref: token, current_period_end: '2026-12-28T11:00:00Z' }
}

function purchase(state: string, expiryTime: string): PlaySubscriptionPurchase {
  return {
    subscriptionState: `SUBSCRIPTION_STATE_${state}`,
    lineItems: [
      {
        productId: 'rcoach_premium_annual',
        expiryTime,
        autoRenewingPlan: { autoRenewEnabled: state === 'ACTIVE' },
      },
    ],
  }
}

function setup(answers: Record<string, PlaySubscriptionPurchase | Error>) {
  const update = vi.fn<(row: PlaySubscriptionRow, patch: PlaySubscriptionPatch) => Promise<boolean>>(
    async () => true,
  )
  const deps = {
    listRows: vi.fn(async () => Object.keys(answers).map(row)),
    authenticate: vi.fn(async (): Promise<unknown> => 'jeton'),
    fetchPurchase: vi.fn(async (token: string) => {
      const answer = answers[token]!
      if (answer instanceof Error) throw answer
      return answer
    }),
    acknowledge: vi.fn(async () => {}),
    update,
    now: () => NOW,
    log: vi.fn(),
  }
  return deps
}

describe('syncPlaySubscriptions', () => {
  it('renouvelé (même passé en free) : Premium et nouvelle échéance', async () => {
    const deps = setup({ t: purchase('ACTIVE', '2027-12-28T11:00:00Z') })
    expect(await syncPlaySubscriptions(deps)).toEqual({ checked: 1, premium: 1, ended: 0, failed: 0 })
    expect(deps.listRows).toHaveBeenCalledWith(PLAY_SYNC_BATCH, NOW)
    expect(deps.update).toHaveBeenCalledWith(
      row('t'),
      expect.objectContaining({
        tier: 'premium',
        status: 'active',
        billing_period: 'annual',
        current_period_end: '2027-12-28T17:00:00.000Z',
      }),
    )
  })

  it('expiré selon Google : Premium retiré', async () => {
    const deps = setup({ t: purchase('EXPIRED', '2026-12-28T11:00:00Z') })
    expect((await syncPlaySubscriptions(deps)).ended).toBe(1)
    expect(deps.update.mock.calls[0]![1]).toMatchObject({ tier: 'free', status: 'canceled' })
  })

  it('erreur ou réponse inexploitable : aucun droit modifié, les autres continuent', async () => {
    const deps = setup({
      reseau: new Error('fetch failed'),
      vide: {},
      ok: purchase('ACTIVE', '2027-01-28T11:00:00Z'),
    })
    expect(await syncPlaySubscriptions(deps)).toEqual({ checked: 3, premium: 1, ended: 0, failed: 2 })
    for (const [updated, patch] of deps.update.mock.calls) {
      if (updated.provider_ref !== 'ok') expect(Object.keys(patch)).toEqual(['updated_at'])
    }
  })

  it('authentification Google impossible : échec global sans aucune écriture', async () => {
    const deps = setup({ t: purchase('ACTIVE', '2027-01-28T11:00:00Z') })
    deps.authenticate.mockRejectedValue(new Error('invalid_grant'))
    await expect(syncPlaySubscriptions(deps)).rejects.toThrow('invalid_grant')
    expect(deps.update).not.toHaveBeenCalled()
  })

  it('rien à vérifier : Google n’est pas appelé', async () => {
    const deps = setup({})
    expect((await syncPlaySubscriptions(deps)).checked).toBe(0)
    expect(deps.authenticate).not.toHaveBeenCalled()
  })

  it('budget de temps dépassé : le reste attend le cron suivant', async () => {
    const answers = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`t${i}`, purchase('ACTIVE', '2027-01-28T11:00:00Z')]),
    )
    const deps = setup(answers)
    let clock = NOW
    deps.now = () => (clock += 1_000)
    const result = await syncPlaySubscriptions(deps)
    expect(result.checked).toBeGreaterThan(0)
    expect(result.checked).toBeLessThan(20)
  })
})
