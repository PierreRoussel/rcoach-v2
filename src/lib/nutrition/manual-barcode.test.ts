import { describe, expect, it } from 'vitest'

import { normalizeManualBarcode } from '@/lib/nutrition/manual-barcode'

describe('normalizeManualBarcode', () => {
  it('accepte EAN-13 avec espaces ou tirets', () => {
    expect(normalizeManualBarcode('3 017620 422003')).toBe('3017620422003')
    expect(normalizeManualBarcode('3017-6204-22003')).toBe('3017620422003')
  })

  it('accepte EAN-8, UPC-A et GTIN-14', () => {
    expect(normalizeManualBarcode('96385074')).toBe('96385074')
    expect(normalizeManualBarcode('012345678905')).toBe('012345678905')
    expect(normalizeManualBarcode('00012345678905')).toBe('00012345678905')
  })

  it('refuse lettres et longueurs inconnues', () => {
    expect(normalizeManualBarcode('ABC123')).toBeNull()
    expect(normalizeManualBarcode('12345')).toBeNull()
    expect(normalizeManualBarcode('')).toBeNull()
  })
})
