import { describe, expect, it } from 'vitest'

import { normalizeCatalogSearch } from '@/lib/catalog/catalog-browse'
import { muscleGroupSlug, publicMuscleGroupLabel } from '@/lib/seo/muscle-group-slugs'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from './muscle-groups'

describe('MUSCLE_GROUP_LABELS', () => {
  it('accentue le libellé affiché des épaules, sans changer la clé stockée ni le slug', () => {
    expect(MUSCLE_GROUP_LABELS.shoulders).toBe('Épaules')
    expect(normalizeMuscleGroup('shoulders')).toBe('shoulders')
    expect(muscleGroupSlug('shoulders')).toBe('epaules')
  })

  it('utilise le même libellé dans l’app et sur les pages publiques', () => {
    expect(publicMuscleGroupLabel('shoulders')).toBe(MUSCLE_GROUP_LABELS.shoulders)
  })

  it('reste trouvable par une recherche sans accent', () => {
    expect(normalizeCatalogSearch(MUSCLE_GROUP_LABELS.shoulders)).toBe(normalizeCatalogSearch('epaules'))
  })
})
