import { describe, expect, it } from 'vitest'

import {
  buildPortionOptions,
  portionInputFromOption,
  portionToStoredFields,
  resolveDefaultPortionSelection,
  resolveInitialPortionOption,
  resolveQuickAddPortion,
} from '@/lib/nutrition/portion-options'
import { findStandardPortions } from '@/lib/nutrition/standard-portions'

function ciqual(name: string) {
  return { name, serving_size_g: 100, serving_label: '100 g' }
}

function firstPortion(name: string) {
  const [portion] = findStandardPortions(ciqual(name))
  return portion ? `${portion.label} ${portion.sizeG}` : null
}

describe('findStandardPortions', () => {
  it.each([
    ['Oeuf, cru', 'œuf moyen 50'],
    ['Œuf, dur', 'œuf moyen 50'],
    ["Oeuf, blanc (blanc d'oeuf), cru", "blanc d'œuf 30"],
    ["Oeuf, jaune (jaune d'oeuf), cru", "jaune d'œuf 18"],
    ['Banane, pulpe, crue', 'banane 120'],
    ['Pomme, pulpe et peau, crue', 'pomme 150'],
    ['Pain de mie, courant', 'tranche de pain de mie 25'],
    ['Yaourt, lait entier, nature', 'pot 125'],
    ['Skyr, nature', 'pot 150'],
    ['Riz blanc, cuit, non salé', 'portion cuite 150'],
    ['Pâtes alimentaires, cuites, sans sel ajouté', 'assiette 200'],
    ["Flocon d'avoine", 'portion 40'],
    ['Poulet, filet, sans peau, cuit', 'filet 120'],
    ['Jambon cuit, supérieur', 'tranche 40'],
    ['Huile d’olive vierge extra', 'cuillère à soupe 10'],
    ['Beurre de cacahuète ou pâte d’arachide', 'cuillère à soupe 15'],
    ['Protéine whey vanille', 'dose 30'],
  ])('%s → %s', (name, expected) => {
    expect(firstPortion(name)).toBe(expected)
  })

  it.each([
    'Pomme de terre, sans peau, cuite à l’eau',
    'Jus de pomme, pur jus',
    'Compote de pomme',
    'Sauce tomate, préemballée',
    'Pâtes aux oeufs frais, cuites',
    'Lait de amande',
    "Porridge de flocons d'avoine, préparé au lait demi-écrémé",
  ])('ne propose pas de portion trompeuse pour « %s »', (name) => {
    const labels = findStandardPortions(ciqual(name)).map((item) => item.label)
    expect(labels).not.toContain('pomme')
    expect(labels).not.toContain('tomate moyenne')
    expect(labels).not.toContain('œuf moyen')
    expect(labels).not.toContain('poignée')
    expect(labels).not.toContain('portion')
  })

  it('ignore les aliments qui ont déjà leur propre portion', () => {
    expect(
      findStandardPortions({ name: 'Yaourt nature', serving_size_g: 125, serving_label: '1 pot' }),
    ).toEqual([])
  })
})

describe('portions usuelles dans le sélecteur', () => {
  const egg = { ...ciqual('Oeuf, cru'), source: 'ciqual' as const }

  it('ajoute les portions usuelles après la portion par défaut', () => {
    expect(buildPortionOptions(egg, []).map((option) => option.id)).toEqual([
      'grams',
      'default',
      'std:oeuf-moyen',
      'std:oeuf-gros',
    ])
  })

  it('évite le doublon avec une portion communautaire de même taille', () => {
    const community = [{ id: 'c1', portion_name: 'œuf', portion_size_g: 50, created_at: '' }]
    expect(buildPortionOptions(egg, community).map((option) => option.id)).toEqual([
      'grams',
      'default',
      'c1',
      'std:oeuf-gros',
    ])
  })

  it('choisit « 1 œuf moyen » par défaut plutôt que « 1 × 100 g »', () => {
    const options = buildPortionOptions(egg, [])
    expect(resolveDefaultPortionSelection(egg, options)).toEqual({
      optionId: 'std:oeuf-moyen',
      quantity: 1,
    })
  })

  it('stocke 2 œufs en grammes et les relit comme 2 œufs', () => {
    const options = buildPortionOptions(egg, [])
    const option = options.find((item) => item.id === 'std:oeuf-moyen')!
    const portion = portionInputFromOption(option, 2, egg)

    expect(portionToStoredFields(egg, portion)).toEqual({ quantity_g: 100, servings: null })
    expect(resolveInitialPortionOption({ mode: 'grams', quantityG: 100 }, egg, [])).toEqual({
      optionId: 'std:oeuf-moyen',
      quantity: 2,
    })
  })
})

describe('resolveQuickAddPortion', () => {
  it('ajout rapide d\'un œuf CIQUAL : 1 œuf moyen (50 g)', () => {
    expect(resolveQuickAddPortion(ciqual('Oeuf cru'))).toEqual({
      portion: { mode: 'servings', servings: 1, servingSizeG: 50 },
      standardLabel: 'œuf moyen',
    })
  })

  it('garde la portion fréquente de l\'utilisateur en priorité', () => {
    const frequent = { mode: 'grams' as const, quantityG: 120 }
    expect(resolveQuickAddPortion(ciqual('Oeuf cru'), frequent)).toEqual({
      portion: frequent,
      standardLabel: null,
    })
  })

  it('sinon 1 × la portion par défaut', () => {
    expect(resolveQuickAddPortion(ciqual('Quinoa soufflé'))).toEqual({
      portion: { mode: 'servings', servings: 1 },
      standardLabel: null,
    })
    expect(
      resolveQuickAddPortion({ name: 'Yaourt', serving_size_g: 125, serving_label: '1 pot' }),
    ).toEqual({ portion: { mode: 'servings', servings: 1 }, standardLabel: null })
    expect(resolveQuickAddPortion(null).portion).toEqual({ mode: 'servings', servings: 1 })
  })

  it('stocke l\'ajout rapide en grammes', () => {
    const egg = ciqual('Oeuf cru')
    expect(portionToStoredFields(egg, resolveQuickAddPortion(egg).portion)).toEqual({
      quantity_g: 50,
      servings: null,
    })
  })
})
