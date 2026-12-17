import { describe, expect, it, vi } from 'vitest'

import {
  AccountDeletionError,
  runAccountDeletion,
  shouldCancelStripeBeforeDeletion,
  type AccountDeletionDeps,
} from './account-deletion.ts'

function deps(overrides: Partial<AccountDeletionDeps> = {}) {
  const calls: string[] = []
  const base: AccountDeletionDeps = {
    fetchSubscription: vi.fn(async () => null),
    cancelStripeSubscriptions: vi.fn(async () => {
      calls.push('stripe')
      return 1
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
  it('résilie Stripe, liste les fichiers, supprime le compte puis les fichiers', async () => {
    const { deps: d, calls } = deps({
      fetchSubscription: async () => ({ provider: 'stripe', status: 'active', provider_ref: 'cus_1' }),
    })

    const result = await runAccountDeletion('u1', d)

    expect(calls).toEqual(['stripe', 'list', 'account', 'file:f1', 'file:f2'])
    expect(d.cancelStripeSubscriptions).toHaveBeenCalledWith('cus_1')
    expect(d.listPersonalStorageFileIds).toHaveBeenCalledWith('u1')
    expect(result).toEqual({
      stripeSubscriptionsCanceled: 1,
      storageFilesDeleted: 2,
      storageFilesFailed: 0,
    })
  })

  it('ne supprime pas le compte si la résiliation Stripe échoue', async () => {
    const { deps: d } = deps({
      fetchSubscription: async () => ({ provider: 'stripe', status: 'active', provider_ref: 'sub_1' }),
      cancelStripeSubscriptions: async () => {
        throw new Error('stripe down')
      },
    })

    await expect(runAccountDeletion('u1', d)).rejects.toBeInstanceOf(AccountDeletionError)
    expect(d.deleteAccount).not.toHaveBeenCalled()
    expect(d.deleteStorageFile).not.toHaveBeenCalled()
  })

  it('n’appelle pas Stripe pour un abonnement Google Play', async () => {
    const { deps: d } = deps({
      fetchSubscription: async () => ({ provider: 'play', status: 'active', provider_ref: 'tok' }),
    })

    await runAccountDeletion('u1', d)
    expect(d.cancelStripeSubscriptions).not.toHaveBeenCalled()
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

  it('propage l’échec de la suppression du compte sans toucher au stockage', async () => {
    const { deps: d } = deps({
      deleteAccount: async () => {
        throw new Error('Not authenticated')
      },
    })

    await expect(runAccountDeletion('u1', d)).rejects.toThrow('Not authenticated')
    expect(d.deleteStorageFile).not.toHaveBeenCalled()
  })
})
