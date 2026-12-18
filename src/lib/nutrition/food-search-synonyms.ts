/**
 * Synonymes de recherche (couche additionnelle, jamais en remplacement de la requête).
 * CIQUAL nomme « Poulet, filet » ce que l'athlète tape « blanc de poulet », « Boisson à
 * base d'amande » ce qu'il appelle « lait d'amande », etc.
 *
 * Entrée et sortie : requêtes déjà normalisées (`normalizeFoodSearchQuery` : minuscules,
 * sans accents, « œ » → « oe », apostrophe droite). Pas d'import : évite un cycle avec
 * `food-search-tokens`.
 */
type FoodSearchSynonymRule = {
  /** Expressions reconnues (mots entiers) dans la requête. */
  terms: string[]
  /** Réécritures proposées à la place de l'expression. */
  expansions: string[]
  /** La règle est ignorée si la requête contient l'une de ces expressions. */
  unless?: string[]
}

const FOOD_SEARCH_SYNONYM_RULES: FoodSearchSynonymRule[] = [
  {
    terms: [
      'blanc de poulet',
      'blancs de poulet',
      'filet de poulet',
      'filets de poulet',
      'escalope de poulet',
    ],
    expansions: ['poulet filet'],
  },
  {
    terms: ['escalope de dinde', 'escalopes de dinde', 'blanc de dinde', 'filet de dinde'],
    expansions: ['dinde escalope'],
  },
  {
    terms: ['whey', 'proteine whey', 'proteines whey'],
    expansions: ['proteine poudre'],
  },
  {
    terms: ['proteine en poudre', 'proteines en poudre', 'poudre de proteine', 'poudre proteinee'],
    expansions: ['whey'],
  },
  {
    terms: ['pdt', 'patate', 'patates'],
    expansions: ['pomme de terre'],
    unless: ['patate douce', 'patates douces'],
  },
  { terms: ['yoghourt', 'yogourt', 'yogurt', 'yoghurt'], expansions: ['yaourt'] },
  { terms: ['pb', 'peanut butter'], expansions: ['beurre de cacahuete'] },
  { terms: ['beurre de cacahuete', 'beurre de cacahuetes'], expansions: ["pate d'arachide"] },
  {
    terms: ['avoine'],
    expansions: ["flocon d'avoine"],
    unless: ['flocon', 'flocons', 'lait', 'boisson'],
  },
  { terms: ["lait d'amande", "lait d'amandes"], expansions: ['boisson amande'] },
  { terms: ['lait de soja', 'lait soja'], expansions: ['boisson soja'] },
  { terms: ["lait d'avoine", 'lait avoine'], expansions: ['boisson avoine'] },
  { terms: ['lait de riz'], expansions: ['boisson riz'] },
  { terms: ['lait de coco'], expansions: ['coco lait'] },
  {
    terms: ['steak hache', 'steack hache'],
    expansions: ['boeuf steak hache'],
    unless: ['boeuf', 'veau', 'soja', 'vegetal'],
  },
  { terms: ['fromage rape'], expansions: ['emmental rape'] },
  { terms: ['skyr'], expansions: ['fromage blanc'] },
  { terms: ['coca', 'coca cola', 'coca-cola'], expansions: ['cola'] },
  { terms: ['soda'], expansions: ['boisson gazeuse'] },
  { terms: ['pain complet'], expansions: ['pain de mie complet'] },
  { terms: ["blanc d'oeuf", "blancs d'oeufs", "blancs d'oeuf"], expansions: ['oeuf blanc'] },
  { terms: ["jaune d'oeuf", "jaunes d'oeufs"], expansions: ['oeuf jaune'] },
  // Aliments du sportif (catalogue générique RCoach, noms « Whey isolat », « Purée d'amande »…).
  {
    terms: ['proteine de lactoserum', 'proteines de lactoserum', 'lactoserum'],
    expansions: ['whey'],
    unless: ['whey'],
  },
  { terms: ['isolate'], expansions: ['isolat'] },
  { terms: ["beurre d'amande", "beurre d'amandes"], expansions: ["puree d'amande"] },
  { terms: ['beurre de noisette', 'beurre de noisettes'], expansions: ['puree de noisette'] },
  { terms: ['beurre de cajou'], expansions: ['puree de cajou'] },
  { terms: ['cream of rice'], expansions: ['creme de riz'] },
  { terms: ['malto'], expansions: ['maltodextrine'] },
  { terms: ['mass gainer', 'prise de masse'], expansions: ['gainer'] },
  { terms: ['barre de proteine', 'barre de proteines', 'barre proteine'], expansions: ['barre proteinee'] },
]

export const FOOD_SEARCH_SYNONYM_MAX_EXPANSIONS = 2

function containsPhrase(query: string, phrase: string) {
  return ` ${query} `.includes(` ${phrase} `)
}

/** Requêtes de remplacement (sans la requête d'origine), au plus 2. */
export function expandFoodSearchSynonyms(normalizedQuery: string): string[] {
  const query = normalizedQuery.trim()
  if (!query) {
    return []
  }

  const expansions = new Set<string>()

  for (const rule of FOOD_SEARCH_SYNONYM_RULES) {
    if (rule.unless?.some((phrase) => containsPhrase(query, phrase))) {
      continue
    }

    const term = rule.terms.find((candidate) => containsPhrase(query, candidate))
    if (!term) {
      continue
    }

    for (const expansion of rule.expansions) {
      const rewritten = ` ${query} `.replace(` ${term} `, ` ${expansion} `).trim()
      if (rewritten !== query) {
        expansions.add(rewritten)
      }
    }
  }

  return [...expansions].slice(0, FOOD_SEARCH_SYNONYM_MAX_EXPANSIONS)
}
