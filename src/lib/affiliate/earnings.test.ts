import { describe, expect, it } from 'vitest'

import { simulateAthleteEarnings, simulateCoachEarnings } from '@/lib/affiliate/earnings'

describe('simulateCoachEarnings', () => {
  it('30 % du net encaissé sur les clients Premium', () => {
    const r = simulateCoachEarnings({ clients: 10, premiumShare: 0.5, annualShare: 0, coachReferrals: 0 })
    expect(r.premiumClients).toBe(5)
    // 999 c / 1,2 × 0,85 × 0,3 ≈ 212,3 c par client
    expect(r.monthlyCommissionCents).toBe(1061)
    expect(r.yearlyCommissionCents).toBe(1061 * 12)
  })

  it('plafonne les mois Pro offerts à 6', () => {
    const r = simulateCoachEarnings({ clients: 0, premiumShare: 0, annualShare: 0, coachReferrals: 10 })
    expect(r.freeProMonths).toBe(6)
    expect(r.freeProValueCents).toBe(6 * 2900)
  })

  it('ignore les entrées invalides', () => {
    const r = simulateCoachEarnings({ clients: -3, premiumShare: Number.NaN, annualShare: 2, coachReferrals: -1 })
    expect(r.totalYearlyValueCents).toBe(0)
  })
})

describe('simulateAthleteEarnings', () => {
  it('1 mois offert par ami abonné, plafond 12', () => {
    expect(simulateAthleteEarnings({ friendsSubscribed: 3 }).freeMonths).toBe(3)
    const r = simulateAthleteEarnings({ friendsSubscribed: 15 })
    expect(r.freeMonths).toBe(12)
    expect(r.overCap).toBe(3)
  })
})
