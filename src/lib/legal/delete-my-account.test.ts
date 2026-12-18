import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/nhost/function-request', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/nhost/function-request')>()),
  postNhostFunction: vi.fn(async () => ({ deleted: true })),
}))

import {
  accountDeletionBillingNotice,
  deleteMyAccount,
  isAccountDeleteFunctionUnavailable,
} from '@/lib/legal/delete-my-account'
import { NhostFunctionError, postNhostFunction } from '@/lib/nhost/function-request'

describe('accountDeletionBillingNotice', () => {
  it('demande de résilier dans le Play Store un abonnement Google Play en cours', () => {
    expect(accountDeletionBillingNotice({ provider: 'play', status: 'active' })).toBe('play')
    expect(accountDeletionBillingNotice({ provider: 'play', status: 'trialing' })).toBe('play')
    expect(accountDeletionBillingNotice({ provider: 'play', status: 'past_due' })).toBe('play')
  })

  it('annonce la résiliation automatique d’un abonnement Stripe', () => {
    expect(accountDeletionBillingNotice({ provider: 'stripe', status: 'active' })).toBe('stripe')
  })

  it('n’affiche rien sans abonnement payant en cours', () => {
    expect(accountDeletionBillingNotice(null)).toBeNull()
    expect(accountDeletionBillingNotice({ provider: 'none', status: 'trialing' })).toBeNull()
    expect(accountDeletionBillingNotice({ provider: 'play', status: 'canceled' })).toBeNull()
  })
})

describe('isAccountDeleteFunctionUnavailable', () => {
  it('replie sur la mutation seulement si la function n’est pas déployée', () => {
    expect(isAccountDeleteFunctionUnavailable(new NhostFunctionError('x', 404, null))).toBe(true)
    expect(
      isAccountDeleteFunctionUnavailable(new Error('Configuration Nhost Functions indisponible.')),
    ).toBe(true)
  })

  it('ne masque pas un échec réel (Stripe, session)', () => {
    expect(isAccountDeleteFunctionUnavailable(new NhostFunctionError('x', 502, null))).toBe(false)
    expect(isAccountDeleteFunctionUnavailable(new NhostFunctionError('x', 401, null))).toBe(false)
    expect(isAccountDeleteFunctionUnavailable(new Error('autre'))).toBe(false)
  })
})

describe('deleteMyAccount', () => {
  afterEach(() => {
    vi.mocked(postNhostFunction).mockClear()
  })

  it('rafraîchit la session avant d’appeler la function (jeton expiré en arrière-plan)', async () => {
    const nhost = {
      refreshSession: vi.fn(async () => ({ accessToken: 'fresh', user: { id: 'u1' } })),
      getUserSession: vi.fn(() => ({ accessToken: 'stale', user: { id: 'u1' } })),
    }
    await expect(deleteMyAccount(nhost as never)).resolves.toBe('u1')
    expect(nhost.refreshSession).toHaveBeenCalledWith(60)
    expect(postNhostFunction).toHaveBeenCalledWith('fresh', 'account-delete')
  })

  it('garde la session courante si le rafraîchissement échoue', async () => {
    const nhost = {
      refreshSession: vi.fn(async () => {
        throw new Error('offline')
      }),
      getUserSession: vi.fn(() => ({ accessToken: 'current', user: { id: 'u1' } })),
    }
    await deleteMyAccount(nhost as never)
    expect(postNhostFunction).toHaveBeenCalledWith('current', 'account-delete')
  })
})
