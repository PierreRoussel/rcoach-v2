import { describe, expect, it } from 'vitest'

import { ONBOARDING_FEATURE_SLIDES } from '@/lib/onboarding/slides'

describe('ONBOARDING_FEATURE_SLIDES', () => {
  it('keeps four themed slides without gradient backgrounds', () => {
    expect(ONBOARDING_FEATURE_SLIDES).toHaveLength(4)
    for (const slide of ONBOARDING_FEATURE_SLIDES) {
      expect(slide.imageSrc.startsWith('/onboarding/')).toBe(true)
      expect(slide.iconBadgeClass).toContain('bg-surface2')
      expect(slide).not.toHaveProperty('background')
    }
  })
})
