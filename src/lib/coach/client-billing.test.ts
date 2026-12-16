import { describe, expect, it } from 'vitest'

import {
  chargeStatus,
  nextMonthlyDueDate,
  parseAmountToCents,
  sortCharges,
  summarizeCharges,
} from './client-billing'

const NOW = new Date(2026, 11, 16)
const base = { label: 'Séance', currency: 'EUR', amount_cents: 5000, paid_at: null as string | null }

describe('chargeStatus', () => {
  it('distingue payé, en retard et à venir', () => {
    expect(chargeStatus({ due_date: '2026-12-01', paid_at: '2026-12-02' }, NOW)).toBe('paid')
    expect(chargeStatus({ due_date: '2026-12-15', paid_at: null }, NOW)).toBe('overdue')
    expect(chargeStatus({ due_date: '2026-12-16', paid_at: null }, NOW)).toBe('due')
  })
})

describe('summarizeCharges', () => {
  it('additionne payé, dû, en retard et trouve la prochaine échéance', () => {
    const s = summarizeCharges(
      [
        { ...base, due_date: '2026-11-01', paid_at: '2026-11-02' },
        { ...base, due_date: '2026-12-01', amount_cents: 3000 },
        { ...base, label: 'Janvier', due_date: '2027-01-05', amount_cents: 8000 },
        { ...base, label: 'Décembre', due_date: '2026-12-20', amount_cents: 8000 },
      ],
      NOW,
    )
    expect(s).toMatchObject({
      currency: 'EUR',
      paidCents: 5000,
      outstandingCents: 19000,
      overdueCents: 3000,
      overdueCount: 1,
      nextDue: { label: 'Décembre', due_date: '2026-12-20' },
    })
  })

  it('renvoie des zéros sans ligne', () => {
    expect(summarizeCharges([], NOW)).toMatchObject({ outstandingCents: 0, nextDue: null })
  })
})

describe('sortCharges', () => {
  it('met les impayés les plus anciens en tête', () => {
    const sorted = sortCharges([
      { id: 'p', due_date: '2026-10-01', paid_at: '2026-10-02' },
      { id: 'b', due_date: '2026-12-20', paid_at: null },
      { id: 'a', due_date: '2026-12-01', paid_at: null },
    ])
    expect(sorted.map((c) => c.id)).toEqual(['a', 'b', 'p'])
  })
})

describe('montants et échéances', () => {
  it('parse les montants saisis en français', () => {
    expect(parseAmountToCents('45')).toBe(4500)
    expect(parseAmountToCents('45,5')).toBe(4550)
    expect(parseAmountToCents('1 200,00 €')).toBe(120000)
    expect(parseAmountToCents('-3')).toBeNull()
    expect(parseAmountToCents('12,345')).toBeNull()
  })

  it('calcule l’échéance mensuelle suivante en bornant la fin de mois', () => {
    expect(nextMonthlyDueDate('2026-12-05')).toBe('2027-01-05')
    expect(nextMonthlyDueDate('2027-01-31')).toBe('2027-02-28')
  })
})
