/** Exact bytes Stripe signed — never re-serialize JSON (breaks HMAC). */
export function readStripeWebhookRawBody(req: {
  rawBody?: unknown
  body?: unknown
}): string | null {
  const raw = req.rawBody

  if (typeof raw === 'string' && raw.length > 0) {
    return raw
  }

  if (raw instanceof Uint8Array) {
    return Buffer.from(raw).toString('utf8')
  }

  // Some runtimes expose Buffer without instanceof matching across realms.
  if (
    raw &&
    typeof raw === 'object' &&
    'type' in raw &&
    (raw as { type?: string }).type === 'Buffer' &&
    'data' in raw &&
    Array.isArray((raw as { data?: unknown }).data)
  ) {
    return Buffer.from((raw as { data: number[] }).data).toString('utf8')
  }

  if (typeof req.body === 'string' && req.body.length > 0) {
    return req.body
  }

  return null
}
