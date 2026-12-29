import { describe, expect, it } from 'vitest'

import { buildMyBooking } from '@/lib/group-class/fixtures'
import {
  awaitsPayment,
  hidesClassPayment,
  payLabel,
  paymentHost,
  paymentSummary,
  paymentUrlError,
} from '@/lib/group-class/payment'
import type { Attendee, PaymentStatus } from '@/lib/group-class/types'

describe('prix et paiement sur Android', () => {
  it('se cachent seulement pour un cours en ligne à plusieurs dans l’app Android', () => {
    expect(hidesClassPayment({ online: true, capacity: 2 }, 'play')).toBe(true)
    expect(hidesClassPayment({ online: true, capacity: 1 }, 'play')).toBe(false)
    expect(hidesClassPayment({ online: false, capacity: 20 }, 'play')).toBe(false)
    expect(hidesClassPayment({ online: true, capacity: 20 }, 'stripe')).toBe(false)
  })
})

describe('lien de paiement', () => {
  it('annonce le vrai site, même quand l’adresse imite un autre', () => {
    expect(paymentHost('https://www.paypal.me/lea/12')).toBe('paypal.me')
    expect(paymentHost('https://paypal.me@pirate.example/lea')).toBe('pirate.example')
    expect(paymentHost('https://pаypal.me/lea')).toMatch(/^xn--/)
    expect(paymentHost('javascript:alert(1)')).toBeNull()
    expect(paymentHost('https://')).toBeNull()
  })

  it('reste facultatif, mais toujours en https et sans espace', () => {
    expect(paymentUrlError('  ')).toBeNull()
    expect(paymentUrlError('https://buy.stripe.com/abc')).toBeNull()
    expect(paymentUrlError('http://paypal.me/lea')).toBeTruthy()
    expect(paymentUrlError('https://paypal.me/lea mercredi')).toBeTruthy()
  })

  it('reprend le prix dans le bouton quand il s’y prête', () => {
    expect(payLabel('12 €')).toBe('Payer 12 €')
    expect(payLabel('Prix libre')).toBe('Payer')
    expect(payLabel('10 € ou 80 € les dix')).toBe('Payer')
    expect(payLabel(null)).toBe('Payer')
  })
})

describe('suivi', () => {
  it('attend la validation du coach, pas la parole de la personne', () => {
    const booking = buildMyBooking({ online: true, payment_required: true })
    expect(awaitsPayment(booking)).toBe(true)
    expect(awaitsPayment({ ...booking, payment_status: 'declared' })).toBe(true)
    expect(awaitsPayment({ ...booking, payment_status: 'paid' })).toBe(false)
    expect(awaitsPayment({ ...booking, online: false })).toBe(false)
  })

  it('résume les paiements', () => {
    const people = (...states: Array<PaymentStatus | null>) =>
      states.map((payment_status) => ({ payment_status }) as Attendee)
    expect(paymentSummary(people('paid', 'paid', 'declared', null))).toBe('2 payés, 1 à vérifier, 1 à payer')
    expect(paymentSummary(people('paid'))).toBe('1 payé')
  })
})
