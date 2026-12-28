import { createSign } from 'node:crypto'

import type { PlaySubscriptionPurchase } from './play-entitlement.ts'
import { readPlayPackageName } from './subscription.ts'

const GOOGLE_TIMEOUT_MS = 8_000

/** Refus HTTP de l'API Google Play (404/410 : token inconnu ou trop ancien). */
export class GooglePlayApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'GooglePlayApiError'
    this.status = status
  }
}

type ServiceAccount = {
  client_email: string
  private_key: string
}

function readServiceAccount(): ServiceAccount {
  const raw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim()
  if (!raw) {
    throw new Error('Missing GOOGLE_PLAY_SERVICE_ACCOUNT_JSON.')
  }

  const parsed = JSON.parse(raw) as ServiceAccount
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('Invalid Google Play service account JSON.')
  }

  return parsed
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')
}

let cachedToken: { value: string; expiresAt: number } | null = null

/** Jeton Google réutilisé jusqu'à 5 minutes avant son expiration (lot du cron). */
export async function getGoogleAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value
  }

  const serviceAccount = readServiceAccount()
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const now = Math.floor(Date.now() / 1000)
  const payload = base64Url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  )

  const unsigned = `${header}.${payload}`
  const signature = createSign('RSA-SHA256')
    .update(unsigned)
    .sign(serviceAccount.private_key, 'base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '')

  const assertion = `${unsigned}.${signature}`

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  })

  const body = (await response.json()) as {
    access_token?: string
    expires_in?: number
    error?: string
  }
  if (!response.ok || !body.access_token) {
    throw new Error(body.error ?? 'Unable to authenticate with Google Play.')
  }

  cachedToken = {
    value: body.access_token,
    expiresAt: Date.now() + ((body.expires_in ?? 3600) - 300) * 1000,
  }
  return body.access_token
}

/** `purchases.subscriptionsv2.get` (remplace `purchases.subscriptions.get`, dépréciée). */
export async function fetchPlaySubscription(
  purchaseToken: string,
): Promise<PlaySubscriptionPurchase> {
  const accessToken = await getGoogleAccessToken()
  const packageName = readPlayPackageName()
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  })

  const payload = (await response.json().catch(() => null)) as
    | (PlaySubscriptionPurchase & { error?: { message?: string } })
    | null

  if (!response.ok || !payload) {
    throw new GooglePlayApiError(
      payload?.error?.message ?? `Google Play verify failed (${response.status}).`,
      response.status,
    )
  }

  return payload
}

/** `purchases.subscriptions.acknowledge` : toujours la méthode à utiliser, sans équivalent v2. */
export async function acknowledgePlaySubscription(input: {
  productId: string
  purchaseToken: string
}): Promise<void> {
  const accessToken = await getGoogleAccessToken()
  const packageName = readPlayPackageName()
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptions/${input.productId}/tokens/${encodeURIComponent(input.purchaseToken)}:acknowledge`

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
  })

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: { message?: string } }
      | null
    throw new Error(payload?.error?.message ?? `Google Play acknowledge failed (${response.status}).`)
  }
}
