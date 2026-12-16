import { describe, expect, it } from 'vitest'

import type { AiMealItem } from '@/lib/nutrition/ai-entry/contract'
import {
  buildAiMealMatch,
  estimateItemGrams,
  matchAiMealItems,
  rankFoodsForItem,
  setMatchFood,
  setMatchGrams,
  setMatchQuickEntry,
  summarizeAiMealMatches,
} from '@/lib/nutrition/ai-entry/match-items'
import {
  buildFoodSearchHaystack,
  extractFoodSearchTokens,
  foodSearchTokenMatches,
} from '@/lib/nutrition/food-search-tokens'
import type { PersonalFoodSearchCandidate } from '@/lib/nutrition/personal-food-search'
import type { Food } from '@/lib/nutrition/types'

const USER_ID = 'user-1'

function food(name: string, overrides: Partial<Food> = {}): Food {
  return {
    id: `food-${name}`,
    user_id: null,
    barcode: null,
    name,
    brand: null,
    calories: 100,
    carbs_g: 10,
    protein_g: 10,
    fat_g: 2,
    salt_g: null,
    sugar_g: null,
    saturated_fat_g: null,
    serving_size_g: 100,
    serving_label: '100 g',
    source: 'ciqual',
    off_product_id: null,
    ciqual_code: name,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

function item(searchQuery: string, overrides: Partial<AiMealItem> = {}): AiMealItem {
  return {
    label: searchQuery,
    quantity: 100,
    unit: 'g',
    gramsEstimate: 100,
    searchQuery,
    confidence: 0.9,
    estimatedKcal: 120,
    ...overrides,
  }
}

const off = (name: string, brand: string, overrides: Partial<Food> = {}) =>
  food(name, { source: 'open_food_facts', brand, ciqual_code: null, off_product_id: name, ...overrides })

/** Catalogue fixture : bons aliments + leurres (cru/cuit, plats composés, sauces, marques). */
const CATALOG: Food[] = [
  food('Riz blanc, cuit', { calories: 130 }),
  food('Riz blanc, cru', { calories: 350 }),
  food('Riz au lait, préemballé'),
  food('Poulet, blanc, sans peau, cuit', { calories: 160 }),
  food('Poulet, cuisse, rôti'),
  food("Blanc d'oeuf, cru"),
  food("Huile d'olive vierge extra", { calories: 900 }),
  food('Olive noire, à l’huile'),
  food('Pâtes alimentaires, cuites'),
  food('Pâtes alimentaires, crues'),
  food('Pâte à tartiner chocolat et noisettes'),
  food('Oeuf, dur'),
  food('Oeuf, cru'),
  food('Pain, baguette, courante'),
  food('Pain de mie, complet'),
  food('Beurre doux'),
  food('Banane, pulpe, crue'),
  food('Pomme, pulpe et peau, crue'),
  food("Pomme de terre, cuite à l'eau"),
  food('Pomme de terre, frite'),
  food('Yaourt nature'),
  off('Yaourt nature', 'Danone', { serving_size_g: 125, serving_label: '1 pot (125 g)' }),
  food('Yaourt aux fruits, sucré'),
  food('Lait demi-écrémé, UHT'),
  food('Lait entier, UHT'),
  food('Café, noir, non sucré'),
  food('Café au lait, préparé'),
  food('Saumon, cuit à la vapeur'),
  food('Saumon fumé'),
  food('Brocoli, cuit'),
  food('Lentilles vertes, cuites'),
  food('Fromage blanc nature, 3% MG'),
  food('Fromage à pâte dure'),
  food('Emmental'),
  food('Jambon blanc, découenné'),
  food('Jambon cru'),
  food('Avocat, pulpe, cru'),
  food('Amandes, grillées'),
  food('Hachis parmentier'),
  food('Boeuf, steak haché 5% MG, cuit'),
  food('Tomate, crue'),
  food('Sauce tomate, préemballée'),
  food('Compote de pomme'),
  food("Flocons d'avoine"),
  food('Miel'),
  food('Thon, au naturel, appertisé'),
  food('Thon, cru'),
  food('Chocolat noir 70% cacao'),
  food('Chocolat au lait'),
]

/** Recherche bouchonnée bruyante : tout aliment qui contient un des tokens, ordre inversé. */
async function fakeSearch(query: string) {
  const tokens = extractFoodSearchTokens(query)
  return [...CATALOG]
    .reverse()
    .filter((candidate) => {
      const haystack = buildFoodSearchHaystack(candidate.name, candidate.brand)
      return tokens.some((token) => foodSearchTokenMatches(haystack, token))
    })
}

/** Golden set : 30 lignes issues de phrases FR (sortie IA bouchonnée) → aliment attendu en tête. */
const GOLDEN_SET: Array<[phrase: string, searchQuery: string, expected: string]> = [
  ['150 g de riz', 'riz blanc cuit', 'Riz blanc, cuit'],
  ['un blanc de poulet', 'blanc de poulet', 'Poulet, blanc, sans peau, cuit'],
  ["une cuillère d'huile d'olive", "huile d'olive", "Huile d'olive vierge extra"],
  ['une assiette de pâtes', 'pâtes cuites', 'Pâtes alimentaires, cuites'],
  ['deux oeufs durs', 'oeuf dur', 'Oeuf, dur'],
  ['un morceau de baguette', 'pain baguette', 'Pain, baguette, courante'],
  ['10 g de beurre', 'beurre', 'Beurre doux'],
  ['une banane', 'banane', 'Banane, pulpe, crue'],
  ['une pomme', 'pomme', 'Pomme, pulpe et peau, crue'],
  ['200 g de pommes de terre', 'pomme de terre cuite', "Pomme de terre, cuite à l'eau"],
  ['un yaourt nature', 'yaourt nature', 'Yaourt nature'],
  ['un yaourt Danone nature', 'yaourt nature Danone', 'Yaourt nature'],
  ['un verre de lait demi-écrémé', 'lait demi-écrémé', 'Lait demi-écrémé, UHT'],
  ['un café noir', 'café noir', 'Café, noir, non sucré'],
  ['un pavé de saumon', 'saumon cuit', 'Saumon, cuit à la vapeur'],
  ['du brocoli', 'brocoli', 'Brocoli, cuit'],
  ['un bol de lentilles', 'lentilles cuites', 'Lentilles vertes, cuites'],
  ['un pot de fromage blanc', 'fromage blanc', 'Fromage blanc nature, 3% MG'],
  ["30 g d'emmental", 'emmental', 'Emmental'],
  ['deux tranches de jambon', 'jambon blanc', 'Jambon blanc, découenné'],
  ['un demi avocat', 'avocat', 'Avocat, pulpe, cru'],
  ["une poignée d'amandes", 'amandes', 'Amandes, grillées'],
  ['une part de hachis parmentier', 'hachis parmentier', 'Hachis parmentier'],
  ['un steak haché', 'steak haché', 'Boeuf, steak haché 5% MG, cuit'],
  ['une tomate', 'tomate', 'Tomate, crue'],
  ['une compote de pommes', 'compote de pomme', 'Compote de pomme'],
  ["40 g de flocons d'avoine", "flocons d'avoine", "Flocons d'avoine"],
  ['une cuillère de miel', 'miel', 'Miel'],
  ['une boîte de thon', 'thon au naturel', 'Thon, au naturel, appertisé'],
  ['deux carrés de chocolat noir', 'chocolat noir', 'Chocolat noir 70% cacao'],
]

describe('golden set — rapprochement catalogue', () => {
  it('place le bon aliment en tête pour au moins 80 % des lignes', async () => {
    const matches = await matchAiMealItems(
      GOLDEN_SET.map(([, searchQuery]) => item(searchQuery)),
      { search: fakeSearch, personal: [], userId: USER_ID },
    )
    const misses = matches
      .map((match, index) => ({ phrase: GOLDEN_SET[index]![0], got: match.food?.name, expected: GOLDEN_SET[index]![2] }))
      .filter(({ got, expected }) => got !== expected)

    expect(GOLDEN_SET).toHaveLength(30)
    if (misses.length) console.info('golden set misses', misses)
    expect(misses.length / GOLDEN_SET.length, JSON.stringify(misses, null, 2)).toBeLessThanOrEqual(0.2)
  })

  it('« 150 g de riz, un blanc de poulet » → riz cuit 150 g et poulet ~120 g', async () => {
    const [rice, chicken] = await matchAiMealItems(
      [
        item('riz blanc cuit', { label: 'riz', quantity: 150 }),
        item('blanc de poulet', { quantity: 1, unit: 'unite', gramsEstimate: 120 }),
      ],
      { search: fakeSearch, personal: [] },
    )
    expect(rice).toMatchObject({ grams: 150, kcal: 195, needsReview: false })
    expect(rice!.food?.name).toBe('Riz blanc, cuit')
    expect(chicken).toMatchObject({ grams: 120, needsReview: true })
    expect(chicken!.food?.name).toBe('Poulet, blanc, sans peau, cuit')
    expect(chicken!.alternatives.length).toBeLessThanOrEqual(3)
  })
})

describe('rankFoodsForItem', () => {
  it('privilégie un aliment récent de l’utilisateur', () => {
    const mine = food('Riz basmati cuit maison', { source: 'user', user_id: USER_ID, ciqual_code: null })
    const personal: PersonalFoodSearchCandidate[] = [{ food: mine, badge: 'recent', rank: 0 }]
    const ranked = rankFoodsForItem(item('riz'), CATALOG, personal, USER_ID)
    expect(ranked[0]?.name).toBe('Riz basmati cuit maison')
  })

  it('remonte le produit OFF quand la marque est citée', () => {
    const ranked = rankFoodsForItem(item('yaourt nature Danone'), CATALOG, [], USER_ID)
    expect(ranked[0]?.brand).toBe('Danone')
  })
})

describe('estimateItemGrams', () => {
  it('convertit cuillères et ml (huiles 0,92 g/ml)', () => {
    expect(estimateItemGrams(item("huile d'olive", { quantity: 1, unit: 'cuillere_soupe' }), null)).toEqual({ grams: 14, estimated: false })
    expect(estimateItemGrams(item('miel', { quantity: 2, unit: 'cuillere_cafe' }), null).grams).toBe(10)
    expect(estimateItemGrams(item('lait', { quantity: 200, unit: 'ml' }), null).grams).toBe(200)
    expect(estimateItemGrams(item("huile d'olive", { quantity: 100, unit: 'ml' }), null).grams).toBe(92)
  })

  it('utilise la portion de l’aliment, sinon l’estimation IA', () => {
    const danone = CATALOG.find((candidate) => candidate.brand === 'Danone')!
    expect(estimateItemGrams(item('yaourt', { quantity: 2, unit: 'pot' }), danone)).toEqual({ grams: 250, estimated: false })
    expect(estimateItemGrams(item('pâtes', { quantity: 1, unit: 'bol', gramsEstimate: 250 }), CATALOG[8]!)).toEqual({ grams: 250, estimated: true })
  })
})

describe('édition des lignes', () => {
  const rice = CATALOG[0]!
  const base = buildAiMealMatch(item('riz blanc cuit', { quantity: 150 }), [rice, CATALOG[1]!], 'k')

  it('recalcule les kcal quand les grammes changent', () => {
    expect(setMatchGrams(base, 200)).toMatchObject({ grams: 200, kcal: 260 })
  })

  it('échange avec une alternative en gardant les grammes', () => {
    const swapped = setMatchFood(base, CATALOG[1]!)
    expect(swapped).toMatchObject({ grams: 150, kcal: 525 })
    expect(swapped.alternatives[0]?.id).toBe(rice.id)
  })

  it('sans correspondance : ligne décochée, puis saisie rapide estimée', () => {
    const none = buildAiMealMatch(item('plat inconnu', { estimatedKcal: 450.4 }), [], 'n')
    expect(none).toMatchObject({ food: null, selected: false, kcal: 0 })
    expect(setMatchQuickEntry(none)).toMatchObject({ quickEntry: true, selected: true, kcal: 450 })
  })

  it('totalise les lignes cochées', () => {
    const none = buildAiMealMatch(item('inconnu'), [], 'n')
    expect(summarizeAiMealMatches([base, none, { ...base, selected: false }])).toEqual({ count: 1, kcal: 195 })
  })
})
