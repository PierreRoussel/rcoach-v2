import { describe, expect, it, vi } from 'vitest'

import {
  ACCOUNT_DELETE_FAILED_CANCEL_SCHEDULED_MESSAGE,
  ACCOUNT_DELETE_FAILED_MESSAGE,
  AccountDeletionError,
  runAccountDeletion,
  shouldCancelStripeBeforeDeletion,
  type AccountDeletionDeps,
} from './account-deletion.ts'

function deps(overrides: Partial<AccountDeletionDeps> = {}) {
  const calls: string[] = []
  const base: AccountDeletionDeps = {
    fetchSubscription: vi.fn(async () => null),
    listStripeSubscriptions: vi.fn(async () => ['sub_1']),
    setStripeCancelAtPeriodEnd: vi.fn(async (id: string, atPeriodEnd: boolean) => {
      calls.push(`${atPeriodEnd ? 'schedule' : 'restore'}:${id}`)
    }),
    cancelStripeSubscriptionNow: vi.fn(async (id: string) => {
      calls.push(`cancel:${id}`)
      return true
    }),
    listPersonalStorageFileIds: vi.fn(async () => {
      calls.push('list')
      return ['f1', 'f2']
    }),
    deleteStorageFile: vi.fn(async (id: string) => {
      calls.push(`file:${id}`)
    }),
    deleteAccount: vi.fn(async () => {
      calls.push('account')
    }),
  }
  return { deps: { ...base, ...overrides }, calls }
}

const STRIPE_ACTIVE = { provider: 'stripe', status: 'active', provider_ref: 'cus_1' } as const

describe('shouldCancelStripeBeforeDeletion', () => {
  it('résilie seulement un abonnement Stripe non résilié avec référence', () => {
    expect(
      shouldCancelStripeBeforeDeletion({ provider: 'stripe', status: 'active', provider_ref: 'sub_1' }),
    ).toBe(true)
    expect(
      shouldCancelStripeBeforeDeletion({ provider: 'stripe', status: 'canceled', provider_ref: 'sub_1' }),
    ).toBe(false)
    expect(
      shouldCancelStripeBeforeDeletion({ provider: 'play', status: 'active', provider_ref: 'tok' }),
    ).toBe(false)
    expect(
      shouldCancelStripeBeforeDeletion({ provider: 'stripe', status: 'active', provider_ref: null }),
    ).toBe(false)
    expect(shouldCancelStripeBeforeDeletion(null)).toBe(false)
  })
})

describe('runAccountDeletion', () => {
  it('programme la résiliation, supprime le compte, résilie immédiatement puis les fichiers', async () => {
    const { deps: d, calls } = deps({ fetchSubscription: async () => ({ ...STRIPE_ACTIVE }) })

    const result = await runAccountDeletion('u1', d)

    expect(calls).toEqual([
      'schedule:sub_1',
      'list',
      'account',
      'cancel:sub_1',
      'file:f1',
      'file:f2',
    ])
    expect(d.listStripeSubscriptions).toHaveBeenCalledWith('cus_1')
    expect(d.listPersonalStorageFileIds).toHaveBeenCalledWith('u1')
    expect(result).toEqual({
      stripeSubscriptionsCanceled: 1,
      storageFilesDeleted: 2,
      storageFilesFailed: 0,
    })
  })

  it('résilie aussi l’abonnement Coach Pro, même sans Premium', async () => {
    const { deps: d, calls } = deps({
      fetchCoachProviderRef: async () => 'sub_coach',
      listStripeSubscriptions: async (ref) => [ref],
    })
    await runAccountDeletion('u1', d)
    expect(calls[0]).toBe('schedule:sub_coach')
    expect(calls).toContain('cancel:sub_coach')
  })

  it('ne supprime pas le compte si Stripe est injoignable', async () => {
    const { deps: d } = deps({
      fetchSubscription: async () => ({ ...STRIPE_ACTIVE }),
      setStripeCancelAtPeriodEnd: async () => {
        throw new Error('stripe down')
      },
    })

    const error = await runAccountDeletion('u1', d).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AccountDeletionError)
    expect((error as AccountDeletionError).code).toBe('stripe_cancel_failed')
    expect(d.deleteAccount).not.toHaveBeenCalled()
    expect(d.deleteStorageFile).not.toHaveBeenCalled()
  })

  it('échec de la suppression : annule la résiliation programmée, Premium intact (D1)', async () => {
    const { deps: d, calls } = deps({
      fetchSubscription: async () => ({ ...STRIPE_ACTIVE }),
      deleteAccount: async () => {
        throw new Error('FK violation')
      },
    })

    const error = (await runAccountDeletion('u1', d).catch((e: unknown) => e)) as AccountDeletionError
    expect(error).toBeInstanceOf(AccountDeletionError)
    expect(error.code).toBe('account_delete_failed')
    expect(error.subscriptionCancelScheduled).toBe(false)
    expect(error.message).toBe(ACCOUNT_DELETE_FAILED_MESSAGE)
    expect(calls).toEqual(['schedule:sub_1', 'list', 'restore:sub_1'])
    expect(d.cancelStripeSubscriptionNow).not.toHaveBeenCalled()
    expect(d.deleteStorageFile).not.toHaveBeenCalled()
  })

  it('échec de la suppression et de l’annulation : message honnête sur la fin de période', async () => {
    const { deps: d } = deps({
      fetchSubscription: async () => ({ ...STRIPE_ACTIVE }),
      setStripeCancelAtPeriodEnd: async (_id: string, atPeriodEnd: boolean) => {
        if (!atPeriodEnd) throw new Error('stripe down')
      },
      deleteAccount: async () => {
        throw new Error('token expired')
      },
    })

    const error = (await runAccountDeletion('u1', d).catch((e: unknown) => e)) as AccountDeletionError
    expect(error.code).toBe('account_delete_failed')
    expect(error.subscriptionCancelScheduled).toBe(true)
    expect(error.message).toBe(ACCOUNT_DELETE_FAILED_CANCEL_SCHEDULED_MESSAGE)
  })

  it('compte supprimé même si la résiliation immédiate échoue (fin de période programmée)', async () => {
    const log = vi.fn()
    const { deps: d } = deps({
      fetchSubscription: async () => ({ ...STRIPE_ACTIVE }),
      cancelStripeSubscriptionNow: async () => {
        throw new Error('stripe down')
      },
      log,
    })

    const result = await runAccountDeletion('u1', d)
    expect(d.deleteAccount).toHaveBeenCalledOnce()
    expect(result.stripeSubscriptionsCanceled).toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('fin de période programmée'))
  })

  it('n’appelle pas Stripe pour un abonnement Google Play', async () => {
    const { deps: d } = deps({
      fetchSubscription: async () => ({ provider: 'play', status: 'active', provider_ref: 'tok' }),
    })

    await runAccountDeletion('u1', d)
    expect(d.listStripeSubscriptions).not.toHaveBeenCalled()
    expect(d.setStripeCancelAtPeriodEnd).not.toHaveBeenCalled()
    expect(d.deleteAccount).toHaveBeenCalledOnce()
  })

  it('supprime le compte même si le stockage échoue, et compte les échecs', async () => {
    const { deps: d } = deps({
      deleteStorageFile: async (id: string) => {
        if (id === 'f2') throw new Error('boom')
      },
    })

    const result = await runAccountDeletion('u1', d)
    expect(d.deleteAccount).toHaveBeenCalledOnce()
    expect(result.storageFilesDeleted).toBe(1)
    expect(result.storageFilesFailed).toBe(1)
  })

  it('supprime le compte si la liste des fichiers est indisponible', async () => {
    const { deps: d } = deps({
      listPersonalStorageFileIds: async () => {
        throw new Error('graphql down')
      },
    })

    const result = await runAccountDeletion('u1', d)
    expect(d.deleteAccount).toHaveBeenCalledOnce()
    expect(result.storageFilesDeleted).toBe(0)
  })

  it('sans abonnement Stripe, propage l’échec de la suppression sans toucher au stockage', async () => {
    const { deps: d } = deps({
      deleteAccount: async () => {
        throw new Error('Not authenticated')
      },
    })

    await expect(runAccountDeletion('u1', d)).rejects.toThrow('Not authenticated')
    expect(d.deleteStorageFile).not.toHaveBeenCalled()
  })
})
