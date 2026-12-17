import { describe, expect, it } from 'vitest'

import {
  buildBarcodeLookupVariants,
  normalizeBarcodeInput,
  pickBarcodeMatch,
} from '@/lib/nutrition/barcode-lookup'

describe('barcode lookup helpers', () => {
  it('normalizes barcode input to digits', () => {
    expect(normalizeBarcodeInput(' 3017620422003 ')).toBe('3017620422003')
  })

  it('builds EAN variants with and without leading zero', () => {
    expect(buildBarcodeLookupVariants('301762042200')).toEqual([
      '301762042200',
      '0301762042200',
    ])
    expect(buildBarcodeLookupVariants('3017620422003')).toEqual([
      '3017620422003',
      '03017620422003',
    ])
    expect(buildBarcodeLookupVariants('03017620422003')).toEqual([
      '03017620422003',
      '3017620422003',
    ])
  })
})

describe('pickBarcodeMatch', () => {
  const food = (id: string, barcode: string | null, offProductId: string | null) =>
    ({ id, barcode, off_product_id: offProductId }) as Parameters<typeof pickBarcodeMatch>[0][0]

  it('respecte l\'ordre des variantes puis préfère barcode à off_product_id', () => {
    const variants = ['3017620422003', '03017620422003']
    const foods = [
      food('off-id', null, '3017620422003'),
      food('padded', '03017620422003', null),
      food('exact', '3017620422003', null),
    ]

    expect(pickBarcodeMatch(foods, variants)?.id).toBe('exact')
    expect(pickBarcodeMatch(foods.slice(0, 2), variants)?.id).toBe('padded')
    expect(pickBarcodeMatch(foods.slice(0, 1), variants)?.id).toBe('off-id')
    expect(pickBarcodeMatch([], variants)).toBeNull()
  })
})
