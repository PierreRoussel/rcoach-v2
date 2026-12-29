import { resolveBillingChannel, type BillingChannel } from '@/lib/billing/billing-channel'
import type { Attendee, MyBooking } from '@/lib/group-class/types'

/** RCoach n'encaisse rien : le coach donne son lien ou une consigne, et confirme les paiements. */

/**
 * Google Play interdit d'orienter vers un autre paiement pour un cours en ligne à plusieurs :
 * l'app Android n'en montre ni le prix, ni le lien, ni la consigne. Un cours sur place ou en
 * tête à tête n'est pas concerné.
 */
export function hidesClassPayment(
  session: { online: boolean; capacity: number },
  channel: BillingChannel = resolveBillingChannel(),
): boolean {
  return channel === 'play' && session.online && session.capacity > 1
}

/** Site ouvert par le lien, affiché avant l'appui. Vide si le lien n'est pas en https. */
export function paymentHost(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const { protocol, hostname } = new URL(url)
    return protocol === 'https:' ? hostname.replace(/^www\./, '') : null
  } catch {
    return null
  }
}

/** Message du cockpit (vouvoiement). Le lien est facultatif. */
export function paymentUrlError(url: string): string | null {
  const value = url.trim()
  if (!value) return null
  return !/\s/.test(value) && paymentHost(value) ? null : 'Le lien doit commencer par https://.'
}

/** « Payer 12 € » : le prix est un texte libre, repris seulement s'il est court et chiffré. */
export function payLabel(price: string | null): string {
  return price && price.length <= 12 && /^\d/.test(price) ? `Payer ${price}` : 'Payer'
}

/** Le coach demande le paiement pour entrer et ne l'a pas encore validé. */
export function awaitsPayment(
  booking: Pick<MyBooking, 'online' | 'payment_required' | 'payment_status'>,
): boolean {
  return booking.online && booking.payment_required && booking.payment_status !== 'paid'
}

export function paymentSummary(attendees: Attendee[]): string {
  const paid = attendees.filter((item) => item.payment_status === 'paid').length
  const declared = attendees.filter((item) => item.payment_status === 'declared').length
  const due = attendees.length - paid - declared
  return [
    `${paid} ${paid > 1 ? 'payés' : 'payé'}`,
    declared > 0 ? `${declared} à vérifier` : '',
    due > 0 ? `${due} à payer` : '',
  ]
    .filter(Boolean)
    .join(', ')
}
