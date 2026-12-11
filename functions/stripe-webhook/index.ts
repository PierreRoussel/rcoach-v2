import { readStripeWebhookRawBody } from '../_billing/stripe-webhook-body.ts'
import { verifyStripeSignature } from '../_billing/stripe-webhook-signature.ts'
import { readStripeWebhookSecrets } from '../_billing/subscription.ts'
import { syncStripeSubscription } from '../stripe-checkout/index.ts'

type FunctionRequest = {
  method: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
  rawBody?: unknown
}

type FunctionResponse = {
  status: (code: number) => FunctionResponse
  json: (body: unknown) => void
}

function readStripeSignature(headers: FunctionRequest['headers']): string | null {
  const raw = headers['stripe-signature'] ?? headers['Stripe-Signature']
  const value = Array.isArray(raw) ? raw[0] : raw
  return value ?? null
}

export default async function stripeWebhook(
  req: FunctionRequest,
  res: FunctionResponse,
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' })
    return
  }

  const secrets = readStripeWebhookSecrets()
  if (secrets.length === 0) {
    res.status(500).json({ error: 'Webhook not configured.' })
    return
  }

  const signature = readStripeSignature(req.headers)
  if (!signature) {
    res.status(400).json({ error: 'Missing Stripe-Signature header.' })
    return
  }

  const rawBody = readStripeWebhookRawBody(req)
  if (!rawBody) {
    // Nhost should expose req.rawBody; never JSON.stringify(parsed) for HMAC.
    res.status(500).json({ error: 'Missing raw webhook body.' })
    return
  }

  const signatureOk = secrets.some((secret) =>
    verifyStripeSignature(rawBody, signature, secret),
  )
  if (!signatureOk) {
    res.status(400).json({ error: 'Invalid signature.' })
    return
  }

  const event = JSON.parse(rawBody) as {
    type: string
    data: { object: Record<string, unknown> }
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        const subscriptionId =
          typeof session.subscription === 'string' ? session.subscription : null
        const userId =
          typeof session.client_reference_id === 'string'
            ? session.client_reference_id
            : typeof session.metadata === 'object' &&
                session.metadata &&
                typeof (session.metadata as Record<string, unknown>).userId === 'string'
              ? ((session.metadata as Record<string, string>).userId ?? null)
              : null

        if (subscriptionId) {
          await syncStripeSubscription(subscriptionId, userId)
        }
        break
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object
        const subscriptionId = typeof subscription.id === 'string' ? subscription.id : null
        if (subscriptionId) {
          await syncStripeSubscription(subscriptionId)
        }
        break
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object
        const subscriptionId =
          typeof invoice.subscription === 'string' ? invoice.subscription : null
        if (subscriptionId) {
          await syncStripeSubscription(subscriptionId)
        }
        break
      }
      default:
        break
    }

    res.status(200).json({ received: true })
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Webhook handling failed.',
    })
  }
}
