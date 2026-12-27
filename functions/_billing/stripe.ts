import { isStripeResourceMissing } from './stripe-resource.ts'
import { applyBillingSubscription, readStripeSecretKey } from './subscription.ts'

type StripeResponse<T> = T & {
  error?: { message?: string; code?: string; type?: string }
}

async function stripeRequest<T>(
  path: string,
  params: Record<string, string>,
): Promise<T> {
  const secretKey = readStripeSecretKey()
  const body = new URLSearchParams(params)

  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })

  const payload = (await response.json()) as StripeResponse<T>
  if (!response.ok) {
    throw new Error(payload.error?.message ?? `Stripe error (${response.status}).`)
  }

  return payload
}

export async function createCheckoutSession(input: {
  userId: string
  customerId?: string | null
  priceId: string
  successUrl: string
  cancelUrl: string
  /** Produit hors Premium athlète, relu par le webhook (`coach_pro`). */
  product?: string
}): Promise<{ id: string; url: string | null }> {
  const params: Record<string, string> = {
    mode: 'subscription',
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: input.userId,
    'line_items[0][price]': input.priceId,
    'line_items[0][quantity]': '1',
    'subscription_data[metadata][userId]': input.userId,
    'metadata[userId]': input.userId,
    allow_promotion_codes: 'true',
  }

  if (input.product) {
    params['metadata[product]'] = input.product
    params['subscription_data[metadata][product]'] = input.product
  }

  // Subscription mode always creates/attaches a Customer — `customer_creation`
  // is only valid for `payment` mode and is rejected by Stripe otherwise.
  if (input.customerId) {
    params.customer = input.customerId
  }

  return stripeRequest('/checkout/sessions', params)
}

export async function createBillingPortalSession(input: {
  customerId: string
  returnUrl: string
}): Promise<{ url: string }> {
  return stripeRequest('/billing_portal/sessions', {
    customer: input.customerId,
    return_url: input.returnUrl,
  })
}

export type StripeSubscription = {
  id: string
  status: string
  /** Absent depuis l'API basil : lire via `readStripePeriodEnd`. */
  current_period_end?: number
  customer?: string
  metadata?: Record<string, string>
  items?: {
    data?: Array<{
      current_period_end?: number
      price?: { recurring?: { interval?: string } }
    }>
  }
}

export async function retrieveSubscription(
  subscriptionId: string,
): Promise<StripeSubscription | null> {
  const secretKey = readStripeSecretKey()
  const response = await fetch(`https://api.stripe.com/v1/subscriptions/${subscriptionId}`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  })

  const payload = (await response.json()) as StripeResponse<StripeSubscription>

  if (!response.ok) {
    if (isStripeResourceMissing(response.status, payload)) {
      return null
    }

    throw new Error(payload.error?.message ?? `Stripe subscription error (${response.status}).`)
  }

  return payload
}

export async function retrieveCustomer(customerId: string): Promise<{ id: string } | null> {
  const secretKey = readStripeSecretKey()
  const response = await fetch(`https://api.stripe.com/v1/customers/${customerId}`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  })

  const payload = (await response.json()) as StripeResponse<{ id: string }>

  if (!response.ok) {
    if (isStripeResourceMissing(response.status, payload)) {
      return null
    }

    throw new Error(payload.error?.message ?? `Stripe customer error (${response.status}).`)
  }

  return payload
}

/**
 * Resolve a Live-mode customer id from DB `provider_ref`.
 * Returns null when the ref is missing in the current Stripe mode (typical Test→Live).
 */
export async function resolveStripeCustomerId(
  providerRef: string | null | undefined,
): Promise<string | null> {
  if (!providerRef) {
    return null
  }

  if (providerRef.startsWith('cus_')) {
    const customer = await retrieveCustomer(providerRef)
    return customer?.id ?? null
  }

  if (providerRef.startsWith('sub_')) {
    const subscription = await retrieveSubscription(providerRef)
    return typeof subscription?.customer === 'string' ? subscription.customer : null
  }

  return null
}

/** Drop a Stripe Test (or deleted) binding so the user can subscribe again in Live. */
export async function clearStaleStripeBinding(userId: string) {
  return applyBillingSubscription({
    userId,
    tier: 'free',
    status: 'canceled',
    billingPeriod: null,
    currentPeriodEnd: null,
    provider: 'none',
    providerRef: null,
  })
}

export const STALE_STRIPE_BINDING_MESSAGE =
  'Abonnement Stripe obsolète (souvent un abo Test). Réabonnez-vous depuis l’offre Premium.'

export function billingPeriodFromStripeInterval(
  interval: string | undefined,
): 'monthly' | 'annual' | null {
  if (interval === 'month') {
    return 'monthly'
  }

  if (interval === 'year') {
    return 'annual'
  }

  return null
}

export function mapStripeSubscriptionStatus(
  status: string,
): 'active' | 'trialing' | 'canceled' | 'past_due' {
  if (status === 'trialing') {
    return 'trialing'
  }

  if (status === 'past_due' || status === 'unpaid') {
    return 'past_due'
  }

  if (status === 'canceled' || status === 'incomplete_expired') {
    return 'canceled'
  }

  return 'active'
}

const STRIPE_TERMINAL_STATUSES = new Set(['canceled', 'incomplete_expired'])

/** Abonnement Stripe encore facturable (à résilier avant suppression du compte). */
export function isStripeSubscriptionCancellable(status: string): boolean {
  return !STRIPE_TERMINAL_STATUSES.has(status)
}

async function stripeGet<T>(path: string): Promise<{ ok: boolean; status: number; payload: StripeResponse<T> }> {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    headers: { Authorization: `Bearer ${readStripeSecretKey()}` },
  })
  return {
    ok: response.ok,
    status: response.status,
    payload: (await response.json()) as StripeResponse<T>,
  }
}

/** Résiliation immédiate. Un abonnement déjà absent (autre mode, supprimé) n'est pas une erreur. */
export async function cancelStripeSubscriptionNow(subscriptionId: string): Promise<boolean> {
  const response = await fetch(
    `https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${readStripeSecretKey()}` },
    },
  )
  const payload = (await response.json()) as StripeResponse<StripeSubscription>

  if (!response.ok) {
    if (isStripeResourceMissing(response.status, payload)) {
      return false
    }

    throw new Error(payload.error?.message ?? `Stripe cancel error (${response.status}).`)
  }

  return true
}

/**
 * Abonnements Stripe encore facturables derrière `provider_ref` (`sub_…` ou `cus_…`).
 * Un abonnement ou un client introuvable donne une liste vide.
 */
export async function listCancellableStripeSubscriptionIds(
  providerRef: string | null | undefined,
): Promise<string[]> {
  if (!providerRef) {
    return []
  }

  if (providerRef.startsWith('sub_')) {
    const subscription = await retrieveSubscription(providerRef)
    if (!subscription || !isStripeSubscriptionCancellable(subscription.status)) {
      return []
    }
    return [subscription.id]
  }

  if (providerRef.startsWith('cus_')) {
    const { ok, status, payload } = await stripeGet<{ data: StripeSubscription[] }>(
      `/subscriptions?customer=${encodeURIComponent(providerRef)}&status=all&limit=100`,
    )
    if (!ok) {
      if (isStripeResourceMissing(status, payload)) {
        return []
      }
      throw new Error(payload.error?.message ?? `Stripe list error (${status}).`)
    }

    return (payload.data ?? [])
      .filter((subscription) => isStripeSubscriptionCancellable(subscription.status))
      .map((subscription) => subscription.id)
  }

  return []
}

/**
 * Programme (ou annule) la résiliation en fin de période : plus de renouvellement,
 * mais l'abonnement reste actif et l'opération est réversible.
 */
export async function setStripeCancelAtPeriodEnd(
  subscriptionId: string,
  cancelAtPeriodEnd: boolean,
): Promise<void> {
  await stripeRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    cancel_at_period_end: cancelAtPeriodEnd ? 'true' : 'false',
  })
}

/**
 * Résilie tous les abonnements Stripe encore actifs derrière `provider_ref`
 * (`sub_…` ou `cus_…`). Retourne le nombre d'abonnements résiliés.
 */
export async function cancelActiveStripeSubscriptions(
  providerRef: string | null | undefined,
): Promise<number> {
  let canceled = 0
  for (const subscriptionId of await listCancellableStripeSubscriptionIds(providerRef)) {
    if (await cancelStripeSubscriptionNow(subscriptionId)) {
      canceled += 1
    }
  }
  return canceled
}
