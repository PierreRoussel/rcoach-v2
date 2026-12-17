/**
 * Insertion de fiches aliments (audit sécurité M2) : fiche perso à son nom, ou mise en
 * cache d'un produit Open Food Facts identifié ; jamais de fiche partagée anonyme libre.
 */
import { describe, expect, it } from 'vitest'

import { canInsert, type FixtureDb } from '@/lib/permissions/hasura-permission-eval'
import { mapOffDraftToFoodInsert } from '@/lib/nutrition/open-food-facts'

const ME = 'me'
const db: FixtureDb = { profiles: [{ id: ME }], foods: [] }

const offDraft = {
  barcode: '3017620422003',
  offProductId: '3017620422003',
  name: 'Pâte à tartiner',
  brand: 'Marque',
  calories: 539,
  carbsG: 57.5,
  proteinG: 6.3,
  fatG: 30.9,
  saltG: 0.107,
  sugarG: 56.3,
  saturatedFatG: 10.6,
  servingSizeG: 15,
  servingLabel: '15 g',
}

describe('foods permissions', () => {
  it('la mise en cache d’un produit OFF par l’app reste autorisée', () => {
    expect(canInsert(db, 'foods', { id: 'n', ...mapOffDraftToFoodInsert(offDraft) }, ME)).toBe(true)
  })

  it('fiche perso : uniquement à son nom', () => {
    const food = { id: 'n', name: 'Mon plat', calories: 100, source: 'user', user_id: ME }
    expect(canInsert(db, 'foods', food, ME)).toBe(true)
    expect(canInsert(db, 'foods', { ...food, user_id: null }, ME)).toBe(false)
    expect(canInsert(db, 'foods', { ...food, user_id: 'other' }, ME)).toBe(false)
  })

  it('pas de fiche OFF partagée sans produit identifié', () => {
    const fake = { id: 'n', name: 'Faux', calories: 1, source: 'open_food_facts', user_id: null }
    expect(canInsert(db, 'foods', fake, ME)).toBe(false)
    expect(canInsert(db, 'foods', { ...fake, barcode: '123' }, ME)).toBe(false)
    expect(canInsert(db, 'foods', { ...fake, source: 'ciqual' }, ME)).toBe(false)
  })
})
