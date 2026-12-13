import {
  readBearerToken,
  readJsonBody,
  readUserIdFromAccessToken,
} from '../_billing/auth.ts'
import {
  billingPeriodFromAppleProductId,
  readAppleBundleId,
  readAppleSharedSecret,
} from '../_billing/apple-product.ts'
import {
  APPLE_VERIFY_RECEIPT_OK,
  isAppleSandboxRetryStatus,
  pickLatestAppleSubscription,
  type AppleVerifyReceiptResponse,
} from '../_billing/apple-receipt.ts'
import { applyBillingSubscription } from '../_billing/subscription.ts'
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

const PRODUCTION_VERIFY_URL = 'https://buy.itunes.apple.com/verifyReceipt'
const SANDBOX_VERIFY_URL = 'https://sandbox.itunes.apple.com/verifyReceipt'

async function postAppleVerifyReceipt(
  url: string,
  receiptData: string,
  password: string,
): Promise<AppleVerifyReceiptResponse> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      'receipt-data': receiptData,
      password,
      'exclude-old-transactions': true,
    }),
  })

  const body = (await response.json()) as AppleVerifyReceiptResponse
  if (!response.ok && typeof body.status !== 'number') {
    throw new Error('Apple verifyReceipt HTTP error.')
  }

  return body
}

export default async function appleVerifyPurchase(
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
    transactionId?: string
    receiptData?: string
    signedTransactionInfo?: string
  }>(req.body)

  if (!body?.productId || (!body.receiptData && !body.signedTransactionInfo)) {
    res.status(400).json({ error: 'Invalid Apple purchase payload.' })
    return
  }

  const billingPeriod = billingPeriodFromAppleProductId(body.productId)
  if (!billingPeriod) {
    res.status(400).json({ error: 'Produit App Store inconnu.' })
    return
  }

  if (!body.receiptData) {
    res.status(400).json({
      error:
        'Reçu App Store manquant. StoreKit 2 JWS nécessite APPLE_ISSUER_ID / clé .p8 (voir docs iOS).',
    })
    return
  }

  try {
    const password = readAppleSharedSecret()
    const bundleId = readAppleBundleId()
    let verification = await postAppleVerifyReceipt(
      PRODUCTION_VERIFY_URL,
      body.receiptData,
      password,
    )

    if (isAppleSandboxRetryStatus(verification.status)) {
      verification = await postAppleVerifyReceipt(
        SANDBOX_VERIFY_URL,
        body.receiptData,
        password,
      )
    }

    if (verification.status !== APPLE_VERIFY_RECEIPT_OK) {
      res.status(400).json({
        error: `Apple verifyReceipt status ${verification.status}.`,
      })
      return
    }

    if (verification.receipt?.bundle_id && verification.receipt.bundle_id !== bundleId) {
      res.status(400).json({ error: 'Bundle id App Store inattendu.' })
      return
    }

    const latest = pickLatestAppleSubscription(verification, body.productId)
    const expiryMs = latest?.expires_date_ms
      ? Number.parseInt(latest.expires_date_ms, 10)
      : Number.NaN

    if (!latest || !Number.isFinite(expiryMs) || expiryMs <= Date.now()) {
      res.status(400).json({ error: 'Abonnement App Store expiré ou introuvable.' })
      return
    }

    await applyBillingSubscription({
      userId,
      tier: 'premium',
      status: 'active',
      billingPeriod,
      currentPeriodEnd: new Date(expiryMs).toISOString(),
      provider: 'apple',
      providerRef: latest.original_transaction_id ?? body.transactionId ?? body.productId,
    })

    res.status(200).json({ ok: true })
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Purchase verification failed.',
    })
  }
}
