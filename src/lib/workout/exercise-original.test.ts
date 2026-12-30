import { expect, it } from 'vitest'

import { findCatalogOriginal } from './exercise-original'

const catalog = [
  { id: 'base', name: 'Bench Press', name_fr: 'Développé couché', is_public: true },
  { id: 'copie', name: 'Mon couché', name_fr: null, is_public: false, forked_from_id: 'base' },
  { id: 'perso', name: 'Squat', name_fr: null, is_public: false },
]

it('retrouve l’original d’une copie renommée', () => {
  expect(findCatalogOriginal({ exerciseId: 'copie', exerciseName: 'Mon couché' }, catalog)?.id).toBe('base')
})

it('retrouve un exercice public par son nom français', () => {
  expect(findCatalogOriginal({ exerciseId: 'inconnu', exerciseName: ' développé Couché ' }, catalog)?.id).toBe('base')
})

it('ne propose jamais un autre exercice perso', () => {
  expect(findCatalogOriginal({ exerciseId: 'x', exerciseName: 'Squat' }, catalog)).toBeNull()
  expect(findCatalogOriginal({ exerciseName: 'Squat' }, undefined)).toBeNull()
})
