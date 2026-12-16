/**
 * Canonicaliseur partagé : extrait le jeton d'équipement encodé dans un nom
 * (« Dumbbell Curl », « Squat (Barbell) », « Squat haltère », « Shoulder Press, Dumbbells »)
 * et renvoie le mouvement nu + l'équipement déduit.
 * Seule heuristique de nommage (rule 15) : picker, libellés, Hevy, création perso, plan de migration.
 */

export type CanonicalEquipment =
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

export type CanonicalExerciseName = {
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
  ['smith_machine', ['smith machine', 'smith', 'barre guidée', 'barre guidee', 'à la barre guidée', 'a la barre guidee']],
  ['trap_bar', ['trap bar', 'trap-bar', 'hex bar', 'hex-bar']],
  ['ez_bar', ['ez bar', 'ez-bar', 'ez curl bar', 'barre ez', 'à la barre ez', 'a la barre ez']],
  ['dumbbell', ['dumbbells', 'dumbbell', 'db', 'aux haltères', 'aux halteres', 'à l\'haltère', 'a l\'haltere', 'haltères', 'halteres', 'haltère', 'haltere']],
  ['barbell', ['barbell', 'bb', 'à la barre', 'a la barre', 'barre']],
  ['kettlebell', ['kettlebells', 'kettlebell', 'kb']],
  ['cable', ['cables', 'cable', 'à la poulie', 'a la poulie', 'poulie']],
  ['band', ['resistance band', 'bands', 'band', 'à l\'élastique', 'a l\'elastique', 'élastique', 'elastique']],
  ['machine', ['machine', 'à la machine', 'a la machine']],
  ['bodyweight', ['bodyweight', 'poids du corps', 'au poids du corps']],
]

/** Mouvements dont le nom sans jeton perd son sens. */
const PROTECTED_REST = new Set([
  'swing',
  'swings',
  'windmill',
  'crossover',
  'cross over',
  'crossovers',
  'pull apart',
  'pull-apart',
  'pull aparts',
  '',
])

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const FRENCH_ONLY = new Set(['barre', 'poulie', 'halteres', 'elastique', 'poids du corps', 'au poids du corps', 'a la barre', 'a la poulie', 'a la machine', 'aux halteres', 'barre ez', 'a la barre ez', 'barre guidee', 'a la barre guidee'])

const ALTERNATION = TOKENS.flatMap(([, words]) => words)
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join('|')

/** En tête de nom, seuls les jetons anglais (« Barre au front » reste intact). */
const PREFIX_ALTERNATION = TOKENS.flatMap(([, words]) => words)
  .filter((word) => /^[a-z -]+$/.test(word) && !FRENCH_ONLY.has(word))
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join('|')

const PAREN_RE = new RegExp(`\\s*\\((${ALTERNATION})\\)\\s*$`, 'i')
const COMMA_RE = new RegExp(`\\s*,\\s*(${ALTERNATION})\\s*$`, 'i')
const PREFIX_RE = new RegExp(`^(${PREFIX_ALTERNATION})\\s+`, 'i')
const SUFFIX_RE = new RegExp(`\\s+(${ALTERNATION})$`, 'i')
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
  return value.replace(/\s{2,}/g, ' ').replace(/\s*,\s*$/, '').trim()
}

function stripOnce(name: string): { rest: string; equipment: CanonicalEquipment } | null {
  for (const re of [PAREN_RE, COMMA_RE, PREFIX_RE, SUFFIX_RE]) {
    const match = name.match(re)
    if (match?.[1]) {
      const equipment = equipmentOfToken(match[1])
      if (equipment) {
        return { rest: tidy(name.replace(re, ' ')), equipment }
      }
    }
  }
  return null
}

export function canonicalizeExerciseName(raw: string): CanonicalExerciseName {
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
    if (PROTECTED_REST.has(stripped.rest.toLowerCase())) {
      return { name: input, equipment: equipment ?? stripped.equipment, weighted, protected: true }
    }
    equipment = equipment ?? stripped.equipment
    name = stripped.rest
  }

  return { name, equipment, weighted, protected: false }
}

/** Clé de comparaison : mouvement nu, insensible à la casse et aux accents. */
export function canonicalExerciseKey(raw: string): string {
  return canonicalizeExerciseName(raw)
    .name.normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

type MovementCandidate = { id: string; name: string; name_fr?: string | null; is_public?: boolean | null }

/**
 * Mouvement déjà au catalogue pour un nom saisi (« Dumbbell Squat » → « Squat » + haltères).
 * Public d'abord. Null si rien ou si le nom est protégé / lesté.
 */
export function findExistingMovement<T extends MovementCandidate>(
  rawName: string,
  catalog: readonly T[],
): { exercise: T; equipment: CanonicalEquipment | null } | null {
  const canonical = canonicalizeExerciseName(rawName)
  const key = canonicalExerciseKey(rawName)
  if (!key || canonical.weighted) {
    return null
  }
  const matches = catalog.filter(
    (item) =>
      canonicalExerciseKey(item.name) === key ||
      (item.name_fr ? canonicalExerciseKey(item.name_fr) === key : false),
  )
  if (matches.length === 0) {
    return null
  }
  const exercise = matches.find((item) => item.is_public) ?? matches[0]!
  return { exercise, equipment: canonical.equipment }
}
