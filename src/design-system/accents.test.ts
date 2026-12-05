import { describe, expect, it } from 'vitest'

import {
  accentIds,
  accents,
  defaultAccentId,
  isAccentId,
  isPremiumAccent,
} from '@/design-system/accents'
import { migrateLegacyThemeId } from '@/design-system/themes'

describe('accents', () => {
  it('defaults to champagne as free accent', () => {
    expect(defaultAccentId).toBe('champagne')
    expect(isPremiumAccent('champagne')).toBe(false)
    expect(accentIds.filter((id) => isPremiumAccent(id))).toHaveLength(5)
  })

  it('validates accent ids', () => {
    expect(isAccentId('coral')).toBe(true)
    expect(isAccentId('pro')).toBe(false)
  })

  it('exposes French labels for the picker', () => {
    expect(accents.coral.label).toBe('Corail')
    expect(accents.lime.label).toBe('Citron')
  })

  it('migrates legacy pro theme to sports-candy + coral hint', () => {
    expect(migrateLegacyThemeId('pro')).toEqual({
      themeId: 'sports-candy',
      accentHint: 'coral',
    })
  })
})
