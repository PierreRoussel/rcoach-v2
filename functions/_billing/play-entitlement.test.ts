import { describe, expect, it } from 'vitest'

import {
  PLAY_RENEWAL_MARGIN_MS,
  playPurchaseHasProduct,
  resolvePlayEntitlement,
  type PlayLineItem,
} from './play-entitlement.ts'

const NOW = Date.parse('2026-12-28T12:00:00Z')
const FUTURE = '2027-01-10T12:00:00Z'
const PAST = '2026-12-28T11:00:00Z'
const IDS = { monthly: 'm', annual: 'a' }

function resolve(state: string | undefined, item: PlayLineItem = {}) {
  return resolvePlayEntitlement(
    {
      subscriptionState: state && `SUBSCRIPTION_STATE_${state}`,
      lineItems: [
        { productId: 'm', expiryTime: FUTURE, autoRenewingPlan: { autoRenewEnabled: true }, ...item },
      ],
    },
    NOW,
    IDS,
  )
}

describe('resolvePlayEntitlement', () => {
  it.each(['ACTIVE', 'IN_GRACE_PERIOD'])('%s : Premium avec marge de renouvellement', (state) => {
    expect(resolve(state)).toEqual({
      kind: 'premium',
      status: 'active',
      productId: 'm',
      billingPeriod: 'monthly',
      currentPeriodEnd: new Date(Date.parse(FUTURE) + PLAY_RENEWAL_MARGIN_MS).toISOString(),
    })
  })

  it('essai gratuit : trialing', () => {
    expect(resolve('ACTIVE', { offerPhase: { freeTrial: {} } })).toMatchObject({
      kind: 'premium',
      status: 'trialing',
    })
  })

  it('actif mais échéance tout juste passée : renouvellement en cours, Premium maintenu', () => {
    expect(resolve('ACTIVE', { expiryTime: PAST })).toMatchObject({
      kind: 'premium',
      currentPeriodEnd: new Date(NOW + PLAY_RENEWAL_MARGIN_MS).toISOString(),
    })
  })

  it('annulé non expiré : Premium jusqu’à la date exacte, sans marge', () => {
    expect(
      resolve('CANCELED', { autoRenewingPlan: { autoRenewEnabled: false } }),
    ).toMatchObject({ kind: 'premium', currentPeriodEnd: new Date(FUTURE).toISOString() })
  })

  it('annulé et échu : plus de Premium', () => {
    expect(resolve('CANCELED', { expiryTime: PAST }).kind).toBe('inactive')
  })

  it.each(['EXPIRED', 'ON_HOLD', 'PAUSED'])('%s : pas de Premium', (state) => {
    expect(resolve(state, { expiryTime: PAST })).toEqual({
      kind: 'inactive',
      endedAt: new Date(PAST).toISOString(),
    })
    // Échéance future incohérente : la fin enregistrée ne dépasse jamais maintenant.
    expect(resolve(state)).toEqual({ kind: 'inactive', endedAt: new Date(NOW).toISOString() })
  })

  it('PENDING : ni Premium ni expiration', () => {
    expect(resolve('PENDING', { expiryTime: undefined })).toEqual({ kind: 'pending' })
  })

  it('réponse inexploitable : unknown, jamais une expiration', () => {
    expect(resolve(undefined).kind).toBe('unknown')
    expect(resolve('UNSPECIFIED').kind).toBe('unknown')
    expect(resolve('EXPIRED', { productId: 'autre' }).kind).toBe('unknown')
    expect(resolve('ACTIVE', { expiryTime: undefined }).kind).toBe('unknown')
    expect(resolvePlayEntitlement({}, NOW, IDS).kind).toBe('unknown')
  })

  it('changement d’offre différé : l’article encore en cours fait foi', () => {
    const purchase = {
      subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
      lineItems: [
        { productId: 'a' },
        { productId: 'm', expiryTime: FUTURE, autoRenewingPlan: { autoRenewEnabled: false } },
      ],
    }
    expect(resolvePlayEntitlement(purchase, NOW, IDS)).toMatchObject({
      kind: 'premium',
      billingPeriod: 'monthly',
    })
    expect(playPurchaseHasProduct(purchase, 'a')).toBe(true)
    expect(playPurchaseHasProduct(purchase, 'b')).toBe(false)
  })
})
