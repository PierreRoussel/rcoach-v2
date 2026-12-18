import { buildFoodSearchHaystack } from '@/lib/nutrition/food-search-tokens'
import type { Food } from '@/lib/nutrition/types'

/**
 * Portions usuelles (grammes de partie comestible) pour les aliments génériques dont la
 * seule portion connue est « 100 g » (CIQUAL, aliments créés sans portion).
 * Valeurs moyennes courantes (portions types ANSES / CIQUAL, calibres du commerce).
 * Purement client : rien n'est écrit en base, l'entrée est stockée en `quantity_g`.
 */
export type StandardPortion = {
  slug: string
  label: string
  sizeG: number
}

type StandardPortionRule = {
  /** Testé sur le nom replié (minuscules, sans accents, « œ » → « oe »). */
  match: RegExp
  exclude?: RegExp
  portions: StandardPortion[]
}

function portion(slug: string, label: string, sizeG: number): StandardPortion {
  return { slug, label, sizeG }
}

/** Ordre = priorité : la première règle qui correspond l'emporte. */
const STANDARD_PORTION_RULES: StandardPortionRule[] = [
  // Œufs
  { match: /^oeuf\b.*\bblanc\b/, portions: [portion('oeuf-blanc', "blanc d'œuf", 30)] },
  { match: /^oeuf\b.*\bjaune\b/, portions: [portion('oeuf-jaune', "jaune d'œuf", 18)] },
  { match: /^oeuf de caille\b/, portions: [portion('oeuf-caille', 'œuf de caille', 10)] },
  {
    match: /^oeuf\b/,
    exclude: /poudre|\bneige\b/,
    portions: [portion('oeuf-moyen', 'œuf moyen', 50), portion('oeuf-gros', 'gros œuf', 60)],
  },

  // Fruits
  { match: /^banane\b/, exclude: /chips|seche|plantain/, portions: [portion('banane', 'banane', 120)] },
  {
    match: /^pomme\b/,
    exclude: /de terre|compote|jus|seche|chips|puree/,
    portions: [portion('pomme', 'pomme', 150)],
  },
  { match: /^poire\b/, exclude: /jus|seche|sirop/, portions: [portion('poire', 'poire', 150)] },
  { match: /^orange\b/, exclude: /jus|confiture/, portions: [portion('orange', 'orange', 150)] },
  { match: /^(clementine|mandarine)\b/, exclude: /jus/, portions: [portion('clementine', 'clémentine', 70)] },
  { match: /^kiwi\b/, portions: [portion('kiwi', 'kiwi', 75)] },
  { match: /^(peche|nectarine)\b/, exclude: /sirop/, portions: [portion('peche', 'pêche', 150)] },
  { match: /^abricot\b.*\bsec/, portions: [portion('abricot-sec', 'abricot sec', 8)] },
  { match: /^abricot\b/, exclude: /sirop|confiture/, portions: [portion('abricot', 'abricot', 45)] },
  { match: /^avocat\b/, portions: [portion('avocat-demi', '½ avocat', 75)] },
  { match: /^tomate cerise\b/, portions: [portion('tomate-cerise', 'tomate cerise', 15)] },
  {
    match: /^tomate\b/,
    exclude: /sauce|concentre|jus|seche|coulis|puree/,
    portions: [portion('tomate', 'tomate moyenne', 100)],
  },
  { match: /^carotte\b/, exclude: /jus|rapee/, portions: [portion('carotte', 'carotte', 80)] },
  {
    match: /^pomme de terre\b/,
    exclude: /frite|chips|puree|flocon/,
    portions: [portion('pomme-de-terre', 'pomme de terre moyenne', 150)],
  },

  // Pains, céréales, féculents
  { match: /\bpain de mie\b/, portions: [portion('pain-de-mie', 'tranche de pain de mie', 25)] },
  { match: /^baguette\b/, portions: [portion('baguette-quart', '¼ de baguette', 60)] },
  {
    match: /^pain\b/,
    exclude: /epice|\blait\b|burger|chocolat|raisin|perdu/,
    portions: [portion('pain-tranche', 'tranche de pain', 40)],
  },
  { match: /^biscotte\b/, portions: [portion('biscotte', 'biscotte', 10)] },
  { match: /^galette de riz\b/, portions: [portion('galette-riz', 'galette de riz', 8)] },
  {
    match: /flocon.*avoine|avoine.*flocon/,
    // Porridge préparé : la portion est un bol, pas 40 g de flocons secs.
    exclude: /porridge|\bprepare/,
    portions: [portion('flocons-avoine', 'portion', 40)],
  },
  {
    match: /cereales pour petit dejeuner|^muesli\b/,
    portions: [portion('cereales-bol', 'bol', 40)],
  },
  { match: /^riz\b.*\bcuit/, portions: [portion('riz-cuit', 'portion cuite', 150)] },
  { match: /^riz\b.*\bcru/, portions: [portion('riz-cru', 'portion crue', 60)] },
  { match: /^pates\b.*\bcuite/, portions: [portion('pates-cuites', 'assiette', 200)] },
  { match: /^pates\b.*\bcrue/, portions: [portion('pates-crues', 'portion crue', 80)] },
  { match: /^croissant\b/, portions: [portion('croissant', 'croissant', 45)] },
  { match: /^pain au chocolat\b/, portions: [portion('pain-au-chocolat', 'pain au chocolat', 60)] },

  // Produits laitiers
  { match: /^skyr\b/, portions: [portion('skyr-pot', 'pot', 150)] },
  { match: /^(yaourt|yoghourt|yogourt)\b/, exclude: /boire/, portions: [portion('yaourt-pot', 'pot', 125)] },
  { match: /^petit.suisse\b/, portions: [portion('petit-suisse', 'petit-suisse', 60)] },
  { match: /^fromage blanc\b/, portions: [portion('fromage-blanc-pot', 'pot', 100)] },
  {
    match: /^lait\b/,
    exclude: /poudre|concentre|riz au lait|chocolat|fermente/,
    portions: [portion('lait-verre', 'verre (200 ml)', 200), portion('lait-bol', 'bol (250 ml)', 250)],
  },
  {
    match: /^(emmental|comte|gruyere|cheddar|camembert|brie|coulommiers|reblochon|cantal|tomme|chevre|feta|parmesan|fromage)\b/,
    exclude: /fromage blanc|rape|fondu/,
    portions: [portion('fromage-portion', 'portion', 30)],
  },

  // Viandes, poissons
  { match: /^poulet\b.*\b(filet|blanc|escalope)\b/, portions: [portion('poulet-filet', 'filet', 120)] },
  { match: /dinde\b.*\bescalope|escalope\b.*\bdinde/, portions: [portion('dinde-escalope', 'escalope', 120)] },
  { match: /\bsteak hache\b/, portions: [portion('steak-hache', 'steak haché', 100)] },
  { match: /^jambon cru\b/, portions: [portion('jambon-cru-tranche', 'tranche', 15)] },
  { match: /^jambon\b/, portions: [portion('jambon-tranche', 'tranche', 40)] },
  { match: /^saumon\b.*\bfume/, portions: [portion('saumon-fume-tranche', 'tranche', 20)] },
  { match: /^saumon\b/, portions: [portion('saumon-pave', 'pavé', 125)] },

  // Matières grasses, sucres, oléagineux
  {
    match: /beurre de cacahuete|beurre d'arachide|puree d'arachide|pate d'arachide/,
    portions: [portion('beurre-cacahuete', 'cuillère à soupe', 15)],
  },
  { match: /^beurre\b/, portions: [portion('beurre-noisette', 'noisette', 10)] },
  { match: /^huile\b/, portions: [portion('huile-cas', 'cuillère à soupe', 10)] },
  { match: /^miel\b/, portions: [portion('miel-cac', 'cuillère à café', 8)] },
  { match: /^confiture\b/, portions: [portion('confiture-cac', 'cuillère à café', 10)] },
  { match: /^sucre\b/, exclude: /glace/, portions: [portion('sucre-morceau', 'morceau', 5)] },
  { match: /^chocolat\b/, exclude: /boisson|poudre|tartiner|chaud/, portions: [portion('chocolat-carre', 'carré', 5)] },
  {
    match: /^(amande|noix|noisette|pistache|noix de cajou)\b/,
    exclude: /\blait\b|boisson|poudre|coco|puree|beurre/,
    portions: [portion('oleagineux-poignee', 'poignée', 30)],
  },

  // Compléments sportifs
  {
    match: /\bwhey\b|proteine.*(poudre|lactoserum)|lactoserum.*proteine|\bisolat\b|\bcaseine\b/,
    portions: [portion('whey-dose', 'dose', 30)],
  },
]

/** L'aliment n'a pas de portion propre (« 100 g » par défaut). */
export function hasGenericDefaultPortion(food: Pick<Food, 'serving_size_g' | 'serving_label'>) {
  const label = (food.serving_label ?? '').trim().toLowerCase()
  return Number(food.serving_size_g) === 100 && (label === '' || label === '100 g' || label === '100g')
}

export function findStandardPortions(
  food: Partial<Pick<Food, 'name' | 'serving_size_g' | 'serving_label'>>,
): StandardPortion[] {
  if (!food.name || !hasGenericDefaultPortion({
    serving_size_g: food.serving_size_g ?? 100,
    serving_label: food.serving_label ?? '100 g',
  })) {
    return []
  }

  const name = buildFoodSearchHaystack(food.name).trim()
  const rule = STANDARD_PORTION_RULES.find(
    (candidate) => candidate.match.test(name) && !candidate.exclude?.test(name),
  )

  return rule ? rule.portions : []
}

export const STANDARD_PORTION_ID_PREFIX = 'std:'

export function isStandardPortionId(id: string) {
  return id.startsWith(STANDARD_PORTION_ID_PREFIX)
}
