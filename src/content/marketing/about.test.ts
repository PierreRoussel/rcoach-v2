import { describe, expect, it } from 'vitest'

import { ABOUT_FACTS, ABOUT_META, ABOUT_SECTIONS } from '@/content/marketing/about'
import {
  PREMIUM_ANNUAL_PRICE_CENTS,
  PREMIUM_MONTHLY_PRICE_CENTS,
} from '@/lib/admin/subscription-mrr-cents'

describe('about page content', () => {
  it('takes its prices from the billing constants', () => {
    const athlete = ABOUT_FACTS.find((fact) => fact.label === 'Prix athlète')?.value ?? ''
    expect(athlete).toContain((PREMIUM_MONTHLY_PRICE_CENTS / 100).toFixed(2).replace('.', ','))
    expect(athlete).toContain((PREMIUM_ANNUAL_PRICE_CENTS / 100).toFixed(2).replace('.', ','))
    expect(ABOUT_FACTS.find((fact) => fact.label === 'Prix coach')?.value).toMatch(/Pro à \d+ €/)
  })

  it('keeps SEO lengths and states the non-medical disclaimer', () => {
    expect(ABOUT_META.description.length).toBeLessThanOrEqual(160)
    expect(`${ABOUT_META.title}`.length).toBeLessThanOrEqual(70)
    const text = ABOUT_SECTIONS.flatMap((section) => section.paragraphs).join(' ')
    expect(text).toMatch(/pas un dispositif médical/)
  })
})
