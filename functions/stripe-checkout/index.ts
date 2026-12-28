import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import {
  COACH_PRO_PRODUCT,
  applyCoachSubscription,
  fetchCoachSubscription,
  isCoachProSubscription,
  readCoachProPriceId,
} from '../_billing/coach-subscription.ts'
import {
  billingPeriodFromStripeInterval,
  clearStaleStripeBinding,
  createCheckoutSession,
  mapStripeSubscriptionStatus,
  resolveStripeCustomerId,
  retrieveSubscription,
} from '../_billing/stripe.ts'
import { readStripePeriodEnd } from '../_billing/stripe-period.ts'
import {
  applyBillingSubscription,
  authUserExists,
  fetchSubscriptionByUserId,
  readStripePriceId,
  type BillingPeriod,
} from '../_billing/subscription.ts'
import { applyFunctionCors, handleFunctionCorsPreflight } from '../_shared/cors.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
  set?: (header: string, value: string) => FunctionResponse
  setHeader?: (header: string, value: string) => FunctionResponse
  send?: (body?: string) => void
  end?: () => void
}

export default async function stripeCheckout(
  req: FunctionRequest,
  res: FunctionResponse,
) {
  if (handleFunctionCorsPreflight(req, res)) {
    return
  }

  applyFunctionCors(req, res)

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const accessToken = readBearerToken(req.headers)
  if (!accessToken) {
    res.status(401).json({ error: 'Unauthorized.' })
    return
  }

  const userId = await readUserIdFromAccessToken(accessToken)
  if (!userId) {
    res.status(401).json({ error: 'Invalid session.' })
    return
  }

  const body = readJsonBody<{
    billingPeriod?: BillingPeriod
    successUrl?: string
    cancelUrl?: string
    product?: string
  }>(req.body)

  if (
    !body?.billingPeriod ||
    (body.billingPeriod !== 'monthly' && body.billingPeriod !== 'annual') ||
    !body.successUrl ||
    !body.cancelUrl ||
    (body.product !== undefined && body.product !== COACH_PRO_PRODUCT)
  ) {
    res.status(400).json({ error: 'Invalid checkout payload.' })
    return
  }

  try {
    if (body.product === COACH_PRO_PRODUCT) {
      const current = await fetchCoachSubscription(userId)
      if (current && current.status !== 'canceled') {
        res.status(409).json({ error: 'Votre abonnement Coach Pro est déjà en place.' })
        return
      }

      const session = await createCheckoutSession({
        userId,
        customerId: await resolveStripeCustomerId(current?.stripe_subscription_id),
        priceId: readCoachProPriceId(body.billingPeriod),
        successUrl: body.successUrl,
        cancelUrl: body.cancelUrl,
        product: COACH_PRO_PRODUCT,
      })
      res.status(200).json({ checkoutUrl: session.url })
      return
    }

    const existing = await fetchSubscriptionByUserId(userId)
    let customerId: string | null = null

    if (existing?.provider === 'stripe' && existing.provider_ref) {
      customerId = await resolveStripeCustomerId(existing.provider_ref)
      if (!customerId) {
        // Test-mode (or deleted) cus_/sub_ still in DB — drop it so Live checkout can proceed.
        await clearStaleStripeBinding(userId)
      }
    }

    const session = await createCheckoutSession({
      userId,
      customerId,
      priceId: readStripePriceId(body.billingPeriod),
      successUrl: body.successUrl,
      cancelUrl: body.cancelUrl,
    })

    res.status(200).json({ checkoutUrl: session.url })
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Checkout failed.',
    })
  }
}

export async function syncStripeSubscription(
  stripeSubscriptionId: string,
  fallbackUserId?: string | null,
): Promise<void> {
  const stripeSubscription = await retrieveSubscription(stripeSubscriptionId)
  if (!stripeSubscription) {
    throw new Error('Stripe subscription not found in current mode.')
  }

  const userId = stripeSubscription.metadata?.userId ?? fallbackUserId
  if (!userId) {
    throw new Error('Missing user id on Stripe subscription.')
  }

  const interval = stripeSubscription.items?.data?.[0]?.price?.recurring?.interval
  const billingPeriod = billingPeriodFromStripeInterval(interval)
  const status = mapStripeSubscriptionStatus(stripeSubscription.status)
  const tier = status === 'canceled' ? 'free' : 'premium'

  // Compte supprimé (résiliation programmée puis immédiate par account-delete) : plus
  // rien à synchroniser, sinon la contrainte FK échoue et Stripe rejoue le webhook
  // pendant 3 jours. Vaut aussi pour la mise à jour « fin de période » (tier premium)
  // qui peut arriver après la suppression.
  if (!(await authUserExists(userId))) {
    return
  }

  // Coach Pro a sa propre table : ne jamais écraser le Premium athlète.
  if (isCoachProSubscription(stripeSubscription)) {
    await applyCoachSubscription(userId, stripeSubscription)
    return
  }

  const currentPeriodEnd = readStripePeriodEnd(stripeSubscription)
  if (!currentPeriodEnd) {
    throw new Error('Missing current period end on Stripe subscription.')
  }

  await applyBillingSubscription({
    userId,
    tier,
    status,
    billingPeriod,
    currentPeriodEnd,
    provider: 'stripe',
    providerRef: stripeSubscription.id,
  })
}
