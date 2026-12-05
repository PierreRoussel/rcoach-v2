import { describe, expect, it } from 'vitest'

import { isPremiumAccent } from '@/design-system/accents'
import {
  canCreateWorkoutTemplate,
  hasEntitlement,
  isPremiumTheme,
} from '@/lib/subscription/entitlements'

describe('entitlements', () => {
  it('gates premium features by tier', () => {
    expect(hasEntitlement('free', 'premium_themes')).toBe(false)
    expect(hasEntitlement('premium', 'premium_themes')).toBe(true)
  })

  it('limits free workout templates', () => {
    expect(canCreateWorkoutTemplate('free', 5)).toBe(true)
    expect(canCreateWorkoutTemplate('free', 6)).toBe(false)
    expect(canCreateWorkoutTemplate('premium', 20)).toBe(true)
  })

  it('marks non-champagne accents as premium', () => {
    expect(isPremiumAccent('champagne')).toBe(false)
    expect(isPremiumAccent('coral')).toBe(true)
    expect(isPremiumAccent('lilac')).toBe(true)
  })

  it('keeps legacy isPremiumTheme helper for old pro id', () => {
    expect(isPremiumTheme('pro')).toBe(true)
    expect(isPremiumTheme('sports-candy')).toBe(false)
  })
})
