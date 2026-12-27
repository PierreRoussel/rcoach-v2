import { describe, expect, it } from 'vitest'

import { getCatalogCategoryPhoto } from '@/lib/catalog/category-photos'

const available = { musculation: '/m.webp', 'musculation--halteres': '/h.webp' }

describe('getCatalogCategoryPhoto', () => {
  it('prend la variante du matériel de la séance, sinon la photo de la catégorie', () => {
    expect(getCatalogCategoryPhoto('musculation', ['halteres'], available)).toBe('/h.webp')
    expect(getCatalogCategoryPhoto('musculation', ['barre'], available)).toBe('/m.webp')
    expect(getCatalogCategoryPhoto('musculation', undefined, available)).toBe('/m.webp')
  })

  it.each(['hiit', 'musculation', 'hybride', 'poids-du-corps', 'mobilite', 'cardio'])('%s a sa photo', (slug) => {
    expect(getCatalogCategoryPhoto(slug)).toBeTruthy()
  })

  it('laisse la figure prendre le relais sans photo', () => {
    expect(getCatalogCategoryPhoto('cardio', [], available)).toBeNull()
    expect(getCatalogCategoryPhoto(null, [], available)).toBeNull()
  })
})
