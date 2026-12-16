/**
 * Suivi facturation du coach : registre de ce que chaque client doit / a payé.
 * Indépendant de l'abonnement RCoach (subscriptions).
 */

export type ChargeKind = 'subscription' | 'session' | 'pack' | 'other'

export const CHARGE_KIND_LABELS: Record<ChargeKind, string> = {
  subscription: 'Abonnement',
  session: 'Séance',
  pack: 'Pack de séances',
  other: 'Autre',
}

export type CoachClientCharge = {
  id: string
  coach_id: string
  coach_client_id: string
  label: string
  kind: ChargeKind
  amount_cents: number
  currency: string
  due_date: string
  paid_at: string | null
  payment_method: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export type ChargeStatus = 'paid' | 'overdue' | 'due'

export const CHARGE_STATUS_LABELS: Record<ChargeStatus, string> = {
  paid: 'Payé',
  overdue: 'En retard',
  due: 'À venir',
}

function todayIso(now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function chargeStatus(
  charge: Pick<CoachClientCharge, 'paid_at' | 'due_date'>,
  now = new Date(),
): ChargeStatus {
  if (charge.paid_at) return 'paid'
  return charge.due_date < todayIso(now) ? 'overdue' : 'due'
}

export type BillingSummary = {
  currency: string
  paidCents: number
  outstandingCents: number
  overdueCents: number
  overdueCount: number
  nextDue: { label: string; due_date: string; amount_cents: number } | null
}

/** Totaux d'un client (ou d'un portefeuille). Devise : celle la plus fréquente. */
export function summarizeCharges(
  charges: Pick<CoachClientCharge, 'label' | 'amount_cents' | 'currency' | 'due_date' | 'paid_at'>[],
  now = new Date(),
): BillingSummary {
  const counts = new Map<string, number>()
  for (const c of charges) counts.set(c.currency, (counts.get(c.currency) ?? 0) + 1)
  const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'EUR'

  let paidCents = 0
  let outstandingCents = 0
  let overdueCents = 0
  let overdueCount = 0
  let nextDue: BillingSummary['nextDue'] = null
  for (const c of charges) {
    if (c.currency !== currency) continue
    const status = chargeStatus(c, now)
    if (status === 'paid') {
      paidCents += c.amount_cents
      continue
    }
    outstandingCents += c.amount_cents
    if (status === 'overdue') {
      overdueCents += c.amount_cents
      overdueCount += 1
    } else if (!nextDue || c.due_date < nextDue.due_date) {
      nextDue = { label: c.label, due_date: c.due_date, amount_cents: c.amount_cents }
    }
  }
  return { currency, paidCents, outstandingCents, overdueCents, overdueCount, nextDue }
}

/** Impayés d'abord (les plus anciens en tête), puis payés du plus récent au plus ancien. */
export function sortCharges<T extends Pick<CoachClientCharge, 'paid_at' | 'due_date'>>(charges: T[]): T[] {
  return [...charges].sort((a, b) => {
    if (!a.paid_at !== !b.paid_at) return a.paid_at ? 1 : -1
    if (!a.paid_at) return a.due_date.localeCompare(b.due_date)
    return (b.paid_at ?? '').localeCompare(a.paid_at ?? '')
  })
}

/** « 45 », « 45,5 », « 1 200,00 », « 45.50 € » → centimes. null si invalide. */
export function parseAmountToCents(input: string): number | null {
  const cleaned = input.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const cents = Math.round(Number(cleaned) * 100)
  return Number.isFinite(cents) && cents <= 100_000_000 ? cents : null
}

export function formatCents(cents: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(cents / 100)
}

/** Échéance suivante d'un abonnement mensuel (même jour, borné à la fin du mois). */
export function nextMonthlyDueDate(dueDate: string): string {
  const [y, m, d] = dueDate.split('-').map(Number)
  const lastDay = new Date(y, m + 1, 0).getDate()
  const next = new Date(y, m, Math.min(d, lastDay))
  return todayIso(next)
}

export { todayIso }
