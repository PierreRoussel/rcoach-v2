import { describe, expect, it } from 'vitest'

import { countUpValue } from '@/lib/ui/count-up'

describe('countUpValue', () => {
  it('part de la valeur initiale et arrive exactement à la cible', () => {
    expect(countUpValue(0, 1800, 0)).toBe(0)
    expect(countUpValue(0, 1800, 1)).toBe(1800)
  })

  it('ease-out : plus de la moitié du chemin à mi-parcours', () => {
    expect(countUpValue(0, 100, 0.5)).toBeGreaterThan(50)
    expect(countUpValue(0, 100, 0.5)).toBeLessThan(100)
  })

  it('descend aussi, et borne la progression', () => {
    expect(countUpValue(500, 200, 1)).toBe(200)
    expect(countUpValue(500, 200, 2)).toBe(200)
    expect(countUpValue(500, 200, -1)).toBe(500)
  })
})
