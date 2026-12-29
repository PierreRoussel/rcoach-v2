import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import { COACH_PRO_PRODUCT, fetchCoachSubscription } from '../_billing/coach-subscription.ts'
import {
  STALE_STRIPE_BINDING_MESSAGE,
  clearStaleStripeBinding,
  createBillingPortalSession,
  resolveStripeCustomerId,
} from '../_billing/stripe.ts'
import { fetchSubscriptionByUserId } from '../_billing/subscription.ts'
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

export default async function stripePortal(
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

  const body = readJsonBody<{ returnUrl?: string; product?: string }>(req.body)
  if (!body?.returnUrl) {
    res.status(400).json({ error: 'Missing returnUrl.' })
    return
  }

  try {
    if (body.product === COACH_PRO_PRODUCT) {
      const coach = await fetchCoachSubscription(userId)
      const coachCustomerId = await resolveStripeCustomerId(coach?.stripe_subscription_id)
      if (!coachCustomerId) {
        res.status(400).json({ error: 'Aucun abonnement Coach Pro associé à ce compte.' })
        return
      }
      const portal = await createBillingPortalSession({
        customerId: coachCustomerId,
        returnUrl: body.returnUrl,
      })
      res.status(200).json({ portalUrl: portal.url })
      return
    }

    const subscription = await fetchSubscriptionByUserId(userId)
    const hadStripeBinding =
      subscription?.provider === 'stripe' && Boolean(subscription.provider_ref)

    const customerId = hadStripeBinding
      ? await resolveStripeCustomerId(subscription?.provider_ref)
      : null

    if (!customerId) {
      if (hadStripeBinding) {
        await clearStaleStripeBinding(userId)
        res.status(409).json({
          error: STALE_STRIPE_BINDING_MESSAGE,
          code: 'stale_stripe_binding',
        })
        return
      }

      res.status(400).json({ error: 'Aucun client Stripe associé à ce compte.' })
      return
    }

    const portal = await createBillingPortalSession({
      customerId,
      returnUrl: body.returnUrl,
    })

    res.status(200).json({ portalUrl: portal.url })
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Portal failed.',
    })
  }
}
