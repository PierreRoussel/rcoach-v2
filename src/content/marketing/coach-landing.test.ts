import { describe, expect, it } from 'vitest'

import {
  COACH_PLANS,
  coachAnnualFreeMonths,
  coachAnnualMonthlyEquivalentCents,
  formatCoachPrice,
} from '@/content/marketing/coach-landing'

const starter = COACH_PLANS.find((plan) => plan.id === 'starter')!
const pro = COACH_PLANS.find((plan) => plan.id === 'pro')!

describe('coach landing pricing', () => {
  it('highlights exactly one paid plan', () => {
    const highlighted = COACH_PLANS.filter((plan) => plan.highlighted)
    expect(highlighted).toHaveLength(1)
    expect(highlighted[0]!.monthlyPriceCents).toBeGreaterThan(0)
  })

  it('shows the annual price as a monthly equivalent rounded down', () => {
    expect(coachAnnualMonthlyEquivalentCents(pro)).toBe(2400)
    expect(formatCoachPrice(coachAnnualMonthlyEquivalentCents(pro))).toBe('24 €')
  })

  it('counts free months on the annual plan', () => {
    expect(coachAnnualFreeMonths(pro)).toBe(2)
    expect(coachAnnualFreeMonths(starter)).toBe(0)
  })

  it('formats euros the French way', () => {
    expect(formatCoachPrice(0)).toBe('0 €')
    expect(formatCoachPrice(2900)).toBe('29 €')
    expect(formatCoachPrice(1990)).toBe('19,90 €')
  })
})
