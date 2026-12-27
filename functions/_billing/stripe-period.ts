/**
 * Lecture tolérante aux versions d'API Stripe. Depuis `2025-03-31.basil` :
 * - `current_period_end` a quitté l'abonnement pour ses lignes (`items.data[]`) ;
 * - `invoice.subscription` est passé sous `parent.subscription_details`.
 * La version reçue dépend du compte Stripe : on accepte les deux formes.
 */
type PeriodSource = {
  current_period_end?: number | null
  items?: { data?: Array<{ current_period_end?: number | null }> }
}

export function readStripePeriodEnd(subscription: PeriodSource): string | null {
  const itemEnds = (subscription.items?.data ?? [])
    .map((item) => item.current_period_end)
    .filter((value): value is number => typeof value === 'number' && value > 0)
  const seconds =
    subscription.current_period_end ?? (itemEnds.length ? Math.min(...itemEnds) : null)

  return typeof seconds === 'number' && seconds > 0
    ? new Date(seconds * 1000).toISOString()
    : null
}

function readId(value: unknown): string | null {
  if (typeof value === 'string') return value || null
  if (value && typeof value === 'object') {
    const id = (value as { id?: unknown }).id
    return typeof id === 'string' ? id : null
  }
  return null
}

export function readInvoiceSubscriptionId(invoice: Record<string, unknown>): string | null {
  const parent = invoice.parent as
    | { subscription_details?: { subscription?: unknown } | null }
    | null
    | undefined
  return readId(invoice.subscription) ?? readId(parent?.subscription_details?.subscription)
}
