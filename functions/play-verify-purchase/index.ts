import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import {
  acknowledgePlaySubscription,
  fetchPlaySubscription,
  GooglePlayApiError,
} from '../_billing/google-play.ts'
import { billingPeriodFromPlayProductId } from '../_billing/play-product.ts'
import { applyPlaySubscription } from '../_billing/play-subscription.ts'
import { PlayPurchaseError, verifyPlayPurchaseForUser } from '../_billing/play-verify.ts'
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

export default async function playVerifyPurchase(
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
    productId?: string
    purchaseToken?: string
  }>(req.body)

  if (!body?.productId || !body.purchaseToken) {
    res.status(400).json({ error: 'Invalid purchase payload.' })
    return
  }

  if (!billingPeriodFromPlayProductId(body.productId)) {
    res.status(400).json({ error: 'Produit Google Play inconnu.' })
    return
  }

  try {
    await verifyPlayPurchaseForUser(
      { userId, productId: body.productId, purchaseToken: body.purchaseToken },
      {
        fetchPurchase: fetchPlaySubscription,
        acknowledge: acknowledgePlaySubscription,
        apply: applyPlaySubscription,
        log: (message, error) => console.error(`[play-verify-purchase] ${message}`, error),
      },
    )
    res.status(200).json({ ok: true })
  } catch (error) {
    if (error instanceof PlayPurchaseError) {
      res.status(error.status).json({ error: error.message })
      return
    }
    console.error('[play-verify-purchase] failed', error)
    if (error instanceof GooglePlayApiError && [400, 404, 410].includes(error.status)) {
      res.status(400).json({ error: 'Achat Google Play introuvable ou trop ancien.' })
      return
    }
    res.status(502).json({
      error: 'Vérification Google Play impossible pour le moment. Réessayez dans quelques instants.',
    })
  }
}
