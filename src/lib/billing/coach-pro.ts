import type { NhostClient } from '@nhost/nhost-js'

import { createStripeCheckoutSession, createStripePortalSession } from '@/lib/billing/billing-api'
import { resolveBillingChannel } from '@/lib/billing/billing-channel'
import type { BillingPeriod } from '@/lib/billing/product-ids'
import { GET_MY_COACH_SUBSCRIPTION } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'

export type CoachSubscription = {
  status: 'active' | 'trialing' | 'past_due' | 'canceled'
  billing_period: BillingPeriod | null
  current_period_end: string | null
}

const COACH_PRICING_PATH = '/pour-les-coachs'

/**
 * Paiement Coach Pro ouvert ? Désactivé par défaut : à activer une fois les tarifs Stripe
 * créés. Web uniquement, l'app Android ne propose pas de paiement hors Google Play.
 */
export function isCoachProCheckoutEnabled(
  flag: string | undefined = import.meta.env.VITE_COACH_PRO_CHECKOUT,
): boolean {
  return flag?.trim() === 'true' && resolveBillingChannel() === 'stripe'
}

/** `past_due` garde la gestion (mettre la carte à jour) au lieu d'un second abonnement. */
export function hasManageableCoachPro(
  subscription: CoachSubscription | null | undefined,
): boolean {
  return Boolean(subscription && subscription.status !== 'canceled')
}

export function coachProCheckoutUrls(origin: string) {
  return {
    successUrl: `${origin}${COACH_PRICING_PATH}?coachCheckout=success#tarifs`,
    cancelUrl: `${origin}${COACH_PRICING_PATH}#tarifs`,
  }
}

export async function fetchMyCoachSubscription(
  nhost: NhostClient,
  userId: string,
): Promise<CoachSubscription | null> {
  const data = await graphqlRequest<{ coach_subscriptions_by_pk: CoachSubscription | null }>(
    nhost,
    GET_MY_COACH_SUBSCRIPTION,
    { userId },
  )
  return data.coach_subscriptions_by_pk
}

function readAccessToken(nhost: NhostClient): string {
  const token = nhost.getUserSession()?.accessToken
  if (!token) {
    throw new Error('Session expirée. Reconnectez-vous.')
  }
  return token
}

export async function openCoachProCheckout(nhost: NhostClient, period: BillingPeriod) {
  const { successUrl, cancelUrl } = coachProCheckoutUrls(window.location.origin)
  window.location.assign(
    await createStripeCheckoutSession(
      readAccessToken(nhost),
      period,
      successUrl,
      cancelUrl,
      'coach_pro',
    ),
  )
}

export async function openCoachProPortal(nhost: NhostClient) {
  const { cancelUrl } = coachProCheckoutUrls(window.location.origin)
  window.location.assign(
    await createStripePortalSession(readAccessToken(nhost), cancelUrl, 'coach_pro'),
  )
}
