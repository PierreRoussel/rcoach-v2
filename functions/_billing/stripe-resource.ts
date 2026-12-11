type StripeErrorBody = {
  error?: {
    type?: string
    code?: string
    message?: string
  }
}

/** Stripe object exists only in the other mode (Test vs Live) or was deleted. */
export function isStripeResourceMissing(
  status: number,
  payload: StripeErrorBody | null | undefined,
): boolean {
  if (status === 404) {
    return true
  }

  const code = payload?.error?.code
  if (code === 'resource_missing') {
    return true
  }

  const message = payload?.error?.message?.toLowerCase() ?? ''
  return (
    message.includes('no such customer') ||
    message.includes('no such subscription') ||
    message.includes('no such price')
  )
}
