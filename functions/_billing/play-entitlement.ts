/**
 * Traduction de `purchases.subscriptionsv2` (Google Play) vers l'abonnement RCoach.
 * https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2
 */
import { billingPeriodFromPlayProductId, readPlayProductIds, type PlayProductIds } from './play-product.ts'
import type { BillingPeriod } from './subscription.ts'

export type PlayLineItem = {
  productId?: string
  expiryTime?: string
  autoRenewingPlan?: { autoRenewEnabled?: boolean }
  offerPhase?: { freeTrial?: unknown }
}

export type PlaySubscriptionPurchase = {
  subscriptionState?: string
  acknowledgementState?: string
  linkedPurchaseToken?: string
  lineItems?: PlayLineItem[]
}

export type PlayEntitlement =
  /** Premium jusqu'à `currentPeriodEnd` (marge de renouvellement comprise). */
  | {
      kind: 'premium'
      status: 'active' | 'trialing'
      productId: string
      billingPeriod: BillingPeriod
      currentPeriodEnd: string
    }
  /** Paiement en attente : aucun droit pour l'instant. */
  | { kind: 'pending' }
  /** Google affirme que l'accès est coupé (expiré, suspendu, en pause, remboursé). */
  | { kind: 'inactive'; endedAt: string | null }
  /** Réponse inexploitable : ne jamais modifier l'abonnement enregistré. */
  | { kind: 'unknown' }

/**
 * Marge ajoutée à l'échéance d'un abonnement qui se renouvelle : évite une coupure entre
 * l'échéance et le passage du cron, y compris dans les anciennes apps qui comparent
 * elles-mêmes `current_period_end`. Un abonnement réellement terminé est coupé dès la
 * vérification suivante, sans attendre la fin de la marge.
 */
export const PLAY_RENEWAL_MARGIN_MS = 6 * 60 * 60 * 1000

function parseExpiry(value: string | undefined): number | null {
  const ms = value ? Date.parse(value) : Number.NaN
  return Number.isFinite(ms) ? ms : null
}

export function playPurchaseHasProduct(
  purchase: PlaySubscriptionPurchase,
  productId: string,
): boolean {
  return Boolean(purchase.lineItems?.some((item) => item.productId === productId))
}

export function isPlayAcknowledgementPending(purchase: PlaySubscriptionPurchase): boolean {
  return purchase.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING'
}

export function resolvePlayEntitlement(
  purchase: PlaySubscriptionPurchase,
  now: number = Date.now(),
  ids: PlayProductIds = readPlayProductIds(),
): PlayEntitlement {
  const state = purchase.subscriptionState
  if (state === 'SUBSCRIPTION_STATE_PENDING') return { kind: 'pending' }
  if (state === 'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED') {
    return { kind: 'inactive', endedAt: null }
  }

  // Changement d'offre différé : l'ancien article court encore, le nouveau n'a pas d'échéance.
  let best: { item: PlayLineItem; productId: string; period: BillingPeriod; expiry: number } | null =
    null
  for (const item of purchase.lineItems ?? []) {
    const period = item.productId ? billingPeriodFromPlayProductId(item.productId, ids) : null
    const expiry = parseExpiry(item.expiryTime)
    if (!item.productId || !period || expiry === null) continue
    if (!best || expiry > best.expiry) best = { item, productId: item.productId, period, expiry }
  }
  if (!best) return { kind: 'unknown' }

  const inactive: PlayEntitlement = {
    kind: 'inactive',
    endedAt: new Date(Math.min(best.expiry, now)).toISOString(),
  }

  let end: number
  switch (state) {
    case 'SUBSCRIPTION_STATE_ACTIVE':
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD':
      // Renouvellement en cours : Google maintient l'accès même si l'échéance vient de passer.
      end = best.item.autoRenewingPlan?.autoRenewEnabled
        ? Math.max(best.expiry, now) + PLAY_RENEWAL_MARGIN_MS
        : best.expiry
      break
    case 'SUBSCRIPTION_STATE_CANCELED':
      end = best.expiry
      break
    case 'SUBSCRIPTION_STATE_EXPIRED':
    case 'SUBSCRIPTION_STATE_ON_HOLD':
    case 'SUBSCRIPTION_STATE_PAUSED':
      return inactive
    default:
      return { kind: 'unknown' }
  }
  if (end <= now) return inactive

  return {
    kind: 'premium',
    status: best.item.offerPhase?.freeTrial ? 'trialing' : 'active',
    productId: best.productId,
    billingPeriod: best.period,
    currentPeriodEnd: new Date(end).toISOString(),
  }
}
