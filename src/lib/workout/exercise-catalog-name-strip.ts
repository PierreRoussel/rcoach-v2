/**
 * Variante stricte du canonicaliseur (`exercise-canonical-name.ts`), réservée au
 * nettoyage unique du catalogue public (`generate:exercise-name-cleanup`).
 * Elle retire aussi les connecteurs (« with », « avec », « à la »), les formes
 * françaises et les jetons en milieu de nom. Ses sorties sont revues à la main
 * fiche par fiche, d'où des règles trop agressives pour la saisie libre : l'app
 * garde le canonicaliseur partagé, qui reste la seule heuristique à l'exécution.
 */

type CanonicalEquipment =
  | 'barbell'
  | 'dumbbell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'ez_bar'
  | 'smith_machine'
  | 'trap_bar'

export type StrippedCatalogName = {
  /** Nom sans jeton d'équipement (inchangé si protégé ou rien détecté). */
  name: string
  equipment: CanonicalEquipment | null
  /** « Weighted Pull Up » / « (Weighted) » : non fusionné en v1. */
  weighted: boolean
  /** Le jeton fait partie du mouvement (« Kettlebell Swing ») : nom conservé. */
  protected: boolean
}

/** Ordre : jetons longs d'abord (« smith machine » avant « machine »). */
const TOKENS: ReadonlyArray<readonly [CanonicalEquipment, readonly string[]]> = [
  ['smith_machine', ['smith machine', 'machine smith', 'smith', 'multi press', 'barre guidée', 'barre guidee']],
  ['trap_bar', ['trap bar', 'trap-bar', 'hex bar', 'hex-bar', 'barre hexagonale', 'barre trap']],
  ['ez_bar', ['ez bar', 'ez-bar', 'ez curl bar', 'sz-bar', 'sz bar', 'barre ez', 'barre sz']],
  ['dumbbell', ['dumbbells', 'dumbbell', 'db', 'haltères', 'halteres', 'haltère', 'haltere']],
  ['barbell', ['barbells', 'barbell', 'bb', 'barre']],
  ['kettlebell', ['kettlebells', 'kettlebell', 'kb']],
  ['cable', ['cables', 'cable', 'poulie']],
  ['band', ['resistance band', 'bands', 'band', 'élastique', 'elastique', 'bande']],
  ['machine', ['machine']],
  ['bodyweight', ['bodyweight', 'poids du corps']],
]

/** Jetons français : jamais retirés en tête de nom (« Barre au front », « Poulie haute… »). */
const FRENCH_ONLY = new Set([
  'machine smith', 'barre guidée', 'barre guidee', 'barre hexagonale', 'barre trap', 'barre ez', 'barre sz',
  'haltères', 'halteres', 'haltère', 'haltere', 'barre', 'poulie', 'élastique', 'elastique', 'bande',
  'poids du corps',
])

/**
 * Mouvements dont le nom sans jeton perd son sens, par équipement retiré :
 * « Kettlebell Swing », « Cable Crossover », « Band Pull-apart », « Foam Roll IT Band »,
 * « Leg Press Machine », « Ski Machine ».
 */
const PROTECTED_REST: Partial<Record<CanonicalEquipment, RegExp>> = {
  kettlebell: /\b(swings?|windmills?|double)\b|\bdeux$/i,
  cable: /\bcross[- ]?overs?\b/i,
  band: /\bpull[- ]?aparts?\b|\b(iliotibial|it)$/i,
  machine: /^(ski|rowing)$|\s(on|using)\s+\S.*$/i,
}

function isProtectedRest(rest: string, equipment: CanonicalEquipment): boolean {
  return rest.trim() === '' || Boolean(PROTECTED_REST[equipment]?.test(rest))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function alternation(words: readonly string[]): string {
  return [...words]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|')
}

const ALL_TOKENS = TOKENS.flatMap(([, words]) => words)
const ALTERNATION = alternation(ALL_TOKENS)
const PREFIX_ALTERNATION = alternation(ALL_TOKENS.filter((word) => !FRENCH_ONLY.has(word)))

/**
 * Liant qui part avec le jeton : « With Dumbbell », « on Machine », « w/ Dumbbells »,
 * « mit SZ-Bar », « avec haltères », « à la barre », « à l'haltère », « aux haltères », « au kettlebell ».
 */
const CONNECTOR =
  "(?:(?:(?:with|using|on|mit|avec|sur|au|aux|à la|a la)(?:\\s+(?:a|an|the|des|une|un|la|le|les))?\\s+)|(?:à l['’]|a l['’]|w\\/\\s*))?"
/** Jeton en milieu de nom (« Rowing avec haltères buste penché ») : liant français obligatoire. */
const MIDDLE_CONNECTOR = '(?:avec(?:\\s+(?:des|une|un|les))?\\s+|aux\\s+)'
const MIDDLE_ALTERNATION = alternation(['haltères', 'halteres', 'haltère', 'haltere', 'élastique', 'elastique', 'kettlebells', 'kettlebell'])
/** Jeton anglais entre deux mots (« Incline Dumbbell Press », « Seated Cable Row »). */
const EN_MIDDLE_ALTERNATION = alternation(['dumbbells', 'dumbbell', 'db', 'barbell', 'cables', 'cable', 'kettlebells', 'kettlebell', 'ez bar', 'ez-bar', 'sz-bar', 'sz bar'])

const PAREN_RE = new RegExp(`\\s*\\(${CONNECTOR}(${ALTERNATION})\\)\\s*$`, 'i')
const COMMA_RE = new RegExp(`\\s*,\\s*${CONNECTOR}(${ALTERNATION})\\s*$`, 'i')
/** Un préfixe suivi d'une préposition française (« Machine à curl ») n'est pas un jeton. */
const PREFIX_RE = new RegExp(`^(${PREFIX_ALTERNATION})\\s+(?!(?:à|a|au|aux|de|du|des)\\s|d['’])`, 'i')
const SUFFIX_RE = new RegExp(`(?:\\s+|(?<=l['’]))${CONNECTOR}(${ALTERNATION})$`, 'i')
const MIDDLE_RE = new RegExp(`\\s+${MIDDLE_CONNECTOR}(${MIDDLE_ALTERNATION})(?=\\s+\\S)`, 'i')
/** « Écarté à la poulie buste penché » ; la position de la poulie (« haute », « basse ») ou la barre fixe restent. */
const FR_MIDDLE_RE = new RegExp(
  "\\s+(?:à la|a la)\\s+(poulie|barre)(?!\\s+(?:hautes?|basses?|fixe|de traction|guidée|guidee|ez|sz|hexagonale|trap)\\b|\\s+d['’])(?=[\\s,]+\\S)",
  'i',
)
const EN_MIDDLE_RE = new RegExp(`(?<=\\S)\\s+(?:(?:on|with|using)\\s+)?(${EN_MIDDLE_ALTERNATION})(?=\\s+[a-z])`, 'i')
const WEIGHTED_RE = /(^weighted\s+)|(\s*\(weighted\)\s*$)|(\s+lest[ée]s?$)/i

function equipmentOfToken(token: string): CanonicalEquipment | null {
  const lower = token.toLowerCase()
  for (const [equipment, words] of TOKENS) {
    if (words.includes(lower)) {
      return equipment
    }
  }
  return null
}

function tidy(value: string): string {
  return value
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/[\s,:;–—-]+$/, '')
    .trim()
}

/** « dumbbell snatch » reste en minuscules ; « Dumbbell Curl » → « Curl », pas « curl ». */
function keepLeadingCase(original: string, rest: string): string {
  const first = original.charAt(0)
  return first !== first.toLowerCase() ? rest.charAt(0).toUpperCase() + rest.slice(1) : rest
}

function stripOnce(name: string): { rest: string; equipment: CanonicalEquipment } | null {
  for (const re of [PAREN_RE, COMMA_RE, PREFIX_RE, SUFFIX_RE, MIDDLE_RE, FR_MIDDLE_RE, EN_MIDDLE_RE]) {
    const match = name.match(re)
    if (match?.[1]) {
      const equipment = equipmentOfToken(match[1])
      if (equipment) {
        return { rest: keepLeadingCase(name, tidy(name.replace(re, ' '))), equipment }
      }
    }
  }
  return null
}

export function stripCatalogEquipment(raw: string): StrippedCatalogName {
  const input = tidy(raw ?? '')
  const weighted = WEIGHTED_RE.test(input)
  let name = input
  let equipment: CanonicalEquipment | null = null

  // Plusieurs jetons possibles (« Shoulder Press, Dumbbells (Dumbbell) ») : on boucle.
  for (let guard = 0; guard < 3; guard += 1) {
    const stripped = stripOnce(name)
    if (!stripped) {
      break
    }
    if (isProtectedRest(stripped.rest, stripped.equipment)) {
      // Le jeton fait partie du mouvement : on garde le nom tel qu'il est à ce stade.
      return { name, equipment: equipment ?? stripped.equipment, weighted, protected: true }
    }
    equipment = equipment ?? stripped.equipment
    name = stripped.rest
  }

  return { name, equipment, weighted, protected: false }
}
