import { describe, expect, it } from 'vitest'

import type { AiMealItem } from '@/lib/nutrition/ai-entry/contract'
import {
  buildAddedFatMatch,
  buildAiMealMatch,
  estimateItemGrams,
  matchAiMealItems,
  loadItemReferenceFoods,
  rankFoodsForItem,
  resolveItemGrams,
  setMatchFood,
  setMatchGrams,
  setMatchQuickEntry,
  shouldAskAddedFat,
  summarizeAiMealMatches,
} from '@/lib/nutrition/ai-entry/match-items'
import {
  buildFoodSearchHaystack,
  extractFoodSearchTokens,
  foodSearchTokenMatches,
} from '@/lib/nutrition/food-search-tokens'
import { findFoodReference } from '@/lib/nutrition/ai-entry/food-reference'
import { indexReferenceFoods } from '@/lib/nutrition/ai-entry/reference-foods'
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

describe('référentiel commun texte / photo', () => {
  const row = (name: string, calories: number, id: { ciqual_code?: string; catalog_slug?: string }) => ({
    ...food(name, { calories, ciqual_code: null, ...(id.ciqual_code ? { ciqual_code: id.ciqual_code } : {}) }),
    catalog_slug: id.catalog_slug ?? null,
  })
  const ROWS = [
    row('Riz blanc, cuit, sans sel ajouté', 155, { ciqual_code: '9104' }),
    row('Pâtes sèches, standard, cuites, sans sel ajouté', 167, { ciqual_code: '9811' }),
    row('Fromage blanc, nature, 2-3% MG', 76, { ciqual_code: '19646' }),
    row('Boeuf, steak haché 15% MG cuit', 239, { ciqual_code: '6255' }),
    row('Yaourt ou lait fermenté, nature', 50, { ciqual_code: '19593' }),
    row("Huile d'olive", 900, { catalog_slug: 'huile-olive' }),
  ]
  const load = async (references: Parameters<typeof indexReferenceFoods>[0]) => indexReferenceFoods(references, ROWS)

  async function match(items: AiMealItem[], search = fakeSearch) {
    const referenceFoods = await loadItemReferenceFoods(items, load)
    return matchAiMealItems(items, { search, personal: [], userId: USER_ID, referenceFoods })
  }

  it('mêmes aliments et mêmes poids par texte ou par photo : mêmes kcal', async () => {
    const text = [
      item('spaghetti cuits', { label: 'spaghettis', foodKey: 'pates', quantity: 180, gramsEstimate: 200, gramsSource: 'explicit' }),
      item('steak haché', { foodKey: 'steak_hache', quantity: 125, gramsEstimate: 100, gramsSource: 'explicit' }),
    ]
    const photo = [
      item('pâtes', { label: 'pâtes', foodKey: 'pates', quantity: 180, gramsEstimate: 260, gramsSource: 'explicit', confidence: 0.7 }),
      item('steak haché cuit', { foodKey: 'steak_hache', quantity: 125, gramsEstimate: 140, gramsSource: 'explicit' }),
    ]
    const pick = (matches: Awaited<ReturnType<typeof match>>) =>
      matches.map(({ food: matched, grams, kcal }) => ({ id: matched?.id, grams, kcal }))
    const fromText = pick(await match(text))
    expect(fromText).toEqual(pick(await match(photo)))
    expect(fromText.map(({ kcal }) => Math.round(kcal))).toEqual([301, 299])
  })

  it.each([
    ['pâtes cuites', 'pates', 167],
    ['spaghetti cuits', 'pates', 167],
    ['riz cuit', 'riz_blanc', 155],
    ['fromage blanc', 'fromage_blanc', 76],
    ['steak haché cuit', 'steak_hache', 239],
  ])('« %s » garde l’aliment de la clé %s malgré une recherche trompeuse', async (query, foodKey, kcal100) => {
    const misleading = async () => [food('Fromage à pâte pressée cuite', { calories: 396 })]
    const [line] = await match([item(query, { foodKey, gramsSource: 'explicit' })], misleading)
    expect(line).toMatchObject({ kcal: kcal100, needsReview: false })
    expect(line!.alternatives.map(({ name }) => name)).toEqual(['Fromage à pâte pressée cuite'])
  })

  it('écarte les fiches vides des alternatives', async () => {
    const search = async () => [food('Pâtes sans valeurs', { calories: 0 }), food('Pâtes fraîches, cuites', { calories: 150 })]
    const [line] = await match([item('pâtes cuites', { foodKey: 'pates', gramsSource: 'explicit' })], search)
    expect(line!.alternatives.map(({ name }) => name)).toEqual(['Pâtes fraîches, cuites'])
  })

  it('marque trouvée : elle l’emporte sur la clé ; introuvable : aliment générique', async () => {
    const branded = item('yaourt nature Danone', { foodKey: 'yaourt_nature', brand: 'Danone', quantity: 1, unit: 'pot', gramsSource: 'count' })
    const [found] = await match([branded])
    expect(found).toMatchObject({ grams: 125 })
    expect(found!.food?.brand).toBe('Danone')

    const [missing] = await match([{ ...branded, brand: 'Inconnue', searchQuery: 'yaourt nature Inconnue' }])
    expect(missing!.food?.ciqual_code).toBe('19593')
  })

  it('ligne absente ou serveur pas à jour : repli sur la recherche', async () => {
    const items = [item('riz', { foodKey: 'riz_blanc', gramsSource: 'explicit' })]
    const failing = await loadItemReferenceFoods(items, async () => {
      throw new Error("field 'catalog_slug' not found")
    })
    const [line] = await matchAiMealItems(items, { search: fakeSearch, personal: [], referenceFoods: failing })
    expect(line!.food?.name).toBe('Riz blanc, cuit')
  })

  it('sans clé, aucune requête de référentiel', async () => {
    let calls = 0
    await loadItemReferenceFoods([item('riz')], async () => {
      calls += 1
      return new Map()
    })
    expect(calls).toBe(0)
  })
})

describe('resolveItemGrams', () => {
  const grams = (overrides: Partial<AiMealItem>) => resolveItemGrams(item('aliment', overrides), null)

  it('explicit : valeur exacte, jamais à vérifier', () => {
    expect(grams({ foodKey: 'riz_blanc', gramsSource: 'explicit', quantity: 173, gramsEstimate: 150 })).toEqual({ grams: 173, estimated: false, unusual: false })
    expect(resolveItemGrams(item("huile d'olive", { foodKey: 'huile', gramsSource: 'explicit', quantity: 1, unit: 'cuillere_soupe' }), null).grams).toBe(14)
  })

  it('count : poids unitaire du référentiel, sinon estimation à vérifier', () => {
    expect(grams({ foodKey: 'oeuf_dur', gramsSource: 'count', quantity: 2, unit: 'unite', gramsEstimate: 130 })).toMatchObject({ grams: 100, estimated: false })
    expect(grams({ foodKey: 'jambon_blanc', gramsSource: 'count', quantity: 3, unit: 'tranche', gramsEstimate: 90 })).toMatchObject({ grams: 120, estimated: false })
    // Une tranche de baguette ou une part de pizza n'est pas l'unité entière.
    expect(grams({ foodKey: 'baguette', gramsSource: 'count', quantity: 2, unit: 'tranche', gramsEstimate: 40 })).toMatchObject({ grams: 40, estimated: true })
    expect(grams({ foodKey: 'pizza', gramsSource: 'count', quantity: 1, unit: 'portion', gramsEstimate: 130 })).toMatchObject({ grams: 130, estimated: true })
  })

  it('portion : quantité × portion du référentiel', () => {
    const base = { foodKey: 'pates', gramsSource: 'portion', quantity: 1, unit: 'portion', gramsEstimate: 250 } as const
    expect(grams({ ...base, portion: 'petite' })).toMatchObject({ grams: 120, estimated: true })
    expect(grams({ ...base, portion: null })).toMatchObject({ grams: 200, estimated: true })
    expect(grams({ ...base, portion: 'grande', quantity: 2 })).toMatchObject({ grams: 600, estimated: true })
    expect(grams({ ...base, foodKey: null })).toMatchObject({ grams: 250, estimated: true })
  })

  it('visual : arrondi à 5 g puis 10 g, hors bornes signalé sans être corrigé', () => {
    const visual = (gramsEstimate: number) => grams({ foodKey: 'riz_blanc', gramsSource: 'visual', gramsEstimate })
    expect(visual(83)).toEqual({ grams: 85, estimated: true, unusual: false })
    expect(visual(184)).toEqual({ grams: 180, estimated: true, unusual: false })
    expect(visual(42)).toMatchObject({ grams: 40, unusual: true })
    expect(visual(520)).toMatchObject({ grams: 520, unusual: true })
  })

  it('réponse de l’ancienne fonction : règle historique', () => {
    const legacy = item('pâtes', { quantity: 1, unit: 'bol', gramsEstimate: 250 })
    expect(resolveItemGrams(legacy, null)).toEqual({ ...estimateItemGrams(legacy, null), unusual: false })
  })
})

describe('saisie rapide et matière grasse', () => {
  it('recalcule la saisie rapide selon les grammes si la densité est connue', () => {
    const unknown = buildAiMealMatch(item('bibimbap', { gramsSource: 'visual', gramsEstimate: 400, kcal100Estimate: 140, estimatedKcal: 600 }), [], 'b')
    const quick = setMatchQuickEntry(unknown)
    expect(quick).toMatchObject({ grams: 400, kcal: 560 })
    expect(setMatchGrams(quick, 200).kcal).toBe(280)
    const legacy = setMatchQuickEntry(buildAiMealMatch(item('bibimbap', { estimatedKcal: 600 }), [], 'l'))
    expect(setMatchGrams(legacy, 200).kcal).toBe(600)
  })

  it('pose la question sans matière grasse ni plat complet, puis ajoute l’huile', () => {
    const line = (foodKey: string) => buildAiMealMatch(item(foodKey, { foodKey }), [food(foodKey)], foodKey)
    expect(shouldAskAddedFat([line('riz_blanc'), line('pomme')])).toBe(true)
    expect(shouldAskAddedFat([line('pomme')])).toBe(false)
    expect(shouldAskAddedFat([line('riz_blanc'), line('beurre')])).toBe(false)
    expect(shouldAskAddedFat([line('salade_verte'), line('lasagnes')])).toBe(false)

    const oil = food("Huile d'olive", { calories: 900 })
    expect(buildAddedFatMatch(14, oil)).toMatchObject({ food: oil, grams: 14, kcal: 126, selected: true })
    // Aliment pas encore en base : saisie rapide équivalente.
    expect(buildAddedFatMatch(5, null)).toMatchObject({ food: null, quickEntry: true, kcal: 45 })
    expect(findFoodReference('huile')).not.toBeNull()
  })
})
