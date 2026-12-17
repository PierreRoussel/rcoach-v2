import { describe, expect, it } from 'vitest'

import {
  accountDeletionBillingNotice,
  isAccountDeleteFunctionUnavailable,
} from '@/lib/legal/delete-my-account'
import { NhostFunctionError } from '@/lib/nhost/function-request'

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
