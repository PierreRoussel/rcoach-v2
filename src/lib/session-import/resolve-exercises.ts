/**
 * Résolution d'un exercice lu (« DC halt incliné », « Bench Press (Dumbbell) ») vers le catalogue.
 * Ordre : alias utilisateur → exact (resolveHevyExerciseMatch) → même mouvement
 * (pluriels, ordre des mots, équipement retiré) → dictionnaire EN (Hevy / Strong)
 * → abréviations FR → flou (Jaro-Winkler, garde-fou sur le mouvement).
 */
import type { Exercise } from '@/lib/graphql/operations'
import { defaultLineEquipment } from '@/lib/workout/exercise-instance-key'
import {
  getCurrentExerciseMergeMap,
  inferEquipmentFromLegacyName,
  resolveHevyExerciseMatch,
  resolveMergeRoot,
  toCurrentSchemaEquipment,
  type ExerciseMergeMap,
} from '@/lib/workout/exercise-merge-map'
import { canonicalizeExerciseName } from '@/lib/workout/exercise-canonical-name'
import type { ImportedExercise } from '@/lib/session-import/schema'
import { stripEquipmentSuffix } from '@/lib/workout/exercise-equipment-family'
import { EN_EXERCISE_ALIASES } from '@/lib/session-import/exercise-name-aliases'

export type ResolutionStatus = 'sure' | 'confirm' | 'unknown'

export type ExerciseCandidate = {
  exercise: Exercise
  score: number
}

export type ExerciseResolution = {
  status: ResolutionStatus
  exercise: Exercise | null
  equipment: string | null
  candidates: ExerciseCandidate[]
  via: 'alias' | 'exact' | 'dictionary' | 'abbreviation' | 'fuzzy' | 'none'
}

export type ImportAlias = {
  alias_normalized: string
  exercise_id: string
  equipment: string | null
}

export const SURE_SCORE = 0.92
export const SURE_GAP = 0.08
export const CONFIRM_SCORE = 0.75

/** Abréviations courantes des programmes FR → nom (FR ou EN) cherché au catalogue. */
export const FR_ABBREVIATIONS: Record<string, string> = {
  dc: 'développé couché',
  'dc incline': 'développé incliné',
  'dc incliné': 'développé incliné',
  'dc decline': 'développé décliné',
  di: 'développé incliné',
  dd: 'développé décliné',
  dm: 'développé militaire',
  ohp: 'développé militaire',
  sdt: 'soulevé de terre',
  'sdt roumain': 'soulevé de terre roumain',
  rdl: 'soulevé de terre roumain',
  sdtj: 'soulevé de terre jambes tendues',
  bss: 'squat bulgare',
  'squat bulg': 'squat bulgare',
  hip: 'hip thrust',
  ht: 'hip thrust',
  'tirage vert': 'tirage vertical',
  'tirage horiz': 'tirage horizontal',
  'rowing halt': 'rowing haltère',
  'leg ext': 'leg extension',
  'leg curl': 'leg curl',
  'elev lat': 'élévations latérales',
  'élév lat': 'élévations latérales',
  'el lat': 'élévations latérales',
  'curl halt': 'curl haltères',
  'ext triceps': 'extension triceps',
  'tractions pronation': 'tractions',
  'pull up': 'pull up',
  'pull-up': 'pull up',
  'chin up': 'chin up',
  dips: 'dips',
  'face pull': 'face pull',
  'mollets debout': 'mollets debout',
  bp: 'bench press',
  'bench': 'bench press',
  'front squat': 'front squat',
  'good morning': 'good morning',
}

const EQUIPMENT_WORDS: Array<[RegExp, string]> = [
  [/\b(halteres?|haltere|halt\.?|dumbbells?|db)\b/, 'dumbbell'],
  [/\b((?:ez|sz)[- ]?bar|ez|sz|barre|barbell|bb)\b/, 'barbell'],
  [/\b(poulie|cable|vis-a-vis)\b/, 'cable'],
  [/\b(machine|smith|guidee)\b/, 'machine'],
  [/\b(kettlebell|kb)\b/, 'kettlebell'],
  [/\b(elastique|bande|band)\b/, 'band'],
  [/\b(pdc|poids du corps|bodyweight)\b/, 'bodyweight'],
]

export function normalizeImportName(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[()[\]{}.,;:!?'"’`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Nom sans équipement : « Développé couché (Barbell) » → « developpe couche ». */
export function equipmentFreeName(name: string) {
  return stripEquipmentWords(normalizeImportName(stripEquipmentSuffix(name)))
}

export function detectEquipmentHint(rawName: string): string | null {
  const normalized = normalizeImportName(rawName)
  for (const [pattern, equipment] of EQUIPMENT_WORDS) {
    if (pattern.test(normalized)) return equipment
  }
  return null
}

function stripEquipmentWords(normalized: string) {
  let value = normalized
  for (const [pattern] of EQUIPMENT_WORDS) {
    value = value.replace(new RegExp(pattern.source, 'g'), ' ')
  }
  return value.replace(/\b(avec|aux?|a la|au|en|sur|with|the|on|using)\b/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Mots soudés ou variantes d'orthographe ramenés à une forme unique. */
const WORD_FORMS: Record<string, string> = {
  pullup: 'pull up',
  chinup: 'chin up',
  pushup: 'push up',
  situp: 'sit up',
  stepup: 'step up',
  deadbug: 'dead bug',
  flye: 'fly',
  flie: 'fly',
  bicep: 'biceps',
  tricep: 'triceps',
}

const PHRASE_FORMS: Array<[RegExp, string]> = [
  [/\bpull down\b/g, 'pulldown'],
  [/\bpush down\b/g, 'pushdown'],
  [/\bskull crusher\b/g, 'skullcrusher'],
]

/** Modificateurs de charge : la charge va sur la série, pas sur l'exercice. */
const LOAD_MODIFIERS = /\b(weighted|lestee?s?)\b/g

/** Pluriels qui changent le sens ou ne se réduisent pas. */
const KEEP_PLURAL = new Set(['biceps', 'triceps', 'press', 'cross', 'abs', 'dos', 'bras', 'corps'])

/** Singulier naïf, appliqué des deux côtés (lu et catalogue) : seule la symétrie compte. */
export function singularizeToken(token: string): string {
  if (token.length <= 2 || KEEP_PLURAL.has(token)) return token
  if (/(ss|sh|ch|x)es$/.test(token)) return token.slice(0, -2)
  if (token.endsWith('ies') && token.length > 4) return `${token.slice(0, -3)}y`
  if (token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1)
  return token
}

function toTokens(normalized: string): string[] {
  let value = normalized
    .replace(LOAD_MODIFIERS, ' ')
    .replace(/[-_/+&]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((token) => {
      const singular = singularizeToken(token)
      return WORD_FORMS[singular] ?? WORD_FORMS[token] ?? singular
    })
    .join(' ')
  for (const [pattern, replacement] of PHRASE_FORMS) value = value.replace(pattern, replacement)
  return value.split(' ').filter(Boolean)
}

/**
 * Jetons comparables d'un nom : accents, casse, ponctuation, équipement et
 * lest retirés, singulier, mots soudés (« Pull-Ups (Weighted) » → pull up).
 */
export function matchTokens(name: string): string[] {
  return toTokens(equipmentFreeName(name))
}

/** Clé ordonnée sans équipement (« hammer curl »). */
export function matchKey(name: string): string {
  return matchTokens(name).join(' ')
}

/** Clé insensible à l'ordre des mots (« curl hammer » = « hammer curl »). */
export function sortedMatchKey(name: string): string {
  return [...matchTokens(name)].sort().join(' ')
}

/** Clé qui garde l'équipement écrit (« rowing machine » ≠ « rowing »). */
function fullMatchKey(name: string): string {
  return toTokens(normalizeImportName(name)).join(' ')
}

type PreparedName = {
  key: string
  sorted: string
  tokens: Set<string>
  /** Nom normalisé sans suffixe d'équipement entre parenthèses. */
  full: string
  /** Ni équipement ni lest écrits dans le nom (« Squat », pas « Cable Crunch »). */
  neutral: boolean
}

const preparedNames = new WeakMap<Exercise, PreparedName[]>()

/** Noms d'un exercice prétraités une seule fois (le catalogue fait ~1 000 lignes). */
function prepareExercise(exercise: Exercise): PreparedName[] {
  const cached = preparedNames.get(exercise)
  if (cached) return cached
  const prepared = [exercise.name, exercise.name_fr]
    .filter((name): name is string => Boolean(name?.trim()))
    .map((name) => {
      const tokens = matchTokens(name)
      return {
        key: tokens.join(' '),
        sorted: [...tokens].sort().join(' '),
        tokens: new Set(tokens),
        full: normalizeImportName(stripEquipmentSuffix(name)),
        neutral: detectEquipmentHint(name) == null && !/\b(weighted|lestee?s?)\b/.test(normalizeImportName(name)),
      }
    })
  preparedNames.set(exercise, prepared)
  return prepared
}

/**
 * Verbe de mouvement : deux noms qui ne partagent aucun de ces mots ne sont pas
 * le même exercice (« Leg Curl » ≠ « Leg Press », « Tirage » ≠ « Développé »).
 */
const MOVEMENT_TOKENS = new Set([
  'curl', 'press', 'extension', 'raise', 'row', 'fly', 'pulldown', 'pushdown', 'squat',
  'deadlift', 'lunge', 'thrust', 'kickback', 'crunch', 'shrug', 'dip', 'pull', 'push',
  'swing', 'plank', 'bridge', 'twist', 'abduction', 'adduction', 'pullover', 'jump',
  'carry', 'walk', 'clean', 'snatch', 'jerk', 'step', 'sit', 'rollout', 'skullcrusher',
  'developpe', 'tirage', 'rowing', 'ecarte', 'elevation', 'fente', 'traction', 'pompe',
  'souleve', 'presse', 'gainage', 'oiseau', 'releve', 'pont',
])

function movementTokens(tokens: Iterable<string>): Set<string> {
  const found = new Set<string>()
  for (const token of tokens) if (MOVEMENT_TOKENS.has(token)) found.add(token)
  return found
}

/** Pénalité si les deux noms désignent des mouvements différents. */
export const MOVEMENT_MISMATCH_FACTOR = 0.7

function movementMismatch(query: Set<string>, candidate: Set<string>): boolean {
  if (query.size === 0 || candidate.size === 0) return false
  for (const token of query) if (candidate.has(token)) return false
  return true
}

type DictionaryIndex = { full: Map<string, readonly string[]>; stripped: Map<string, readonly string[]> }

let dictionaryIndex: DictionaryIndex | null = null

/**
 * Dictionnaire EN indexé comme les noms lus. Une entrée qui écrit un équipement
 * (« rowing machine », « dumbbell row ») ne répond qu'à ce nom complet.
 */
function getDictionary(): DictionaryIndex {
  if (dictionaryIndex) return dictionaryIndex
  const full = new Map<string, readonly string[]>()
  const stripped = new Map<string, readonly string[]>()
  for (const [source, value] of Object.entries(EN_EXERCISE_ALIASES)) {
    const target = typeof value === 'string' ? [value] : value
    const fullKey = fullMatchKey(source)
    full.set(fullKey, target)
    full.set([...fullKey.split(' ')].sort().join(' '), target)
    if (matchKey(source) === fullKey) {
      stripped.set(fullKey, target)
      stripped.set(sortedMatchKey(source), target)
    }
  }
  dictionaryIndex = { full, stripped }
  return dictionaryIndex
}

/** Noms du catalogue visés par le dictionnaire EN pour un nom lu (ordre de préférence), ou null. */
export function lookupDictionaryTargets(rawName: string): readonly string[] | null {
  const { full, stripped } = getDictionary()
  const fullKey = fullMatchKey(rawName)
  return (
    full.get(fullKey) ??
    full.get([...fullKey.split(' ')].sort().join(' ')) ??
    stripped.get(matchKey(rawName)) ??
    stripped.get(sortedMatchKey(rawName)) ??
    null
  )
}

/** Premier nom du catalogue visé par le dictionnaire EN pour un nom lu, ou null. */
export function lookupDictionaryTarget(rawName: string): string | null {
  return lookupDictionaryTargets(rawName)?.[0] ?? null
}

function supportsEquipment(exercise: Exercise, equipment: string | null): boolean {
  if (!equipment) return false
  const options = exercise.equipment_options ?? []
  return options.length === 0 ? exercise.equipment === equipment : options.includes(equipment)
}

/** Exercices du même mouvement (clé sans équipement, ordre des mots indifférent). */
function movementFamily(names: string[], catalog: Exercise[]): Exercise[] {
  const keys = new Set(names.flatMap((name) => [matchKey(name), sortedMatchKey(name)]).filter(Boolean))
  if (keys.size === 0) return []
  return catalog.filter((exercise) =>
    prepareExercise(exercise).some((name) => keys.has(name.key) || keys.has(name.sorted)),
  )
}

/**
 * Meilleur exercice d'un même mouvement : équipement lu pris en charge, puis
 * nom visé, puis même nom hors suffixe, nom sans équipement, public.
 */
function pickInFamily(
  family: Exercise[],
  options: { hint: string | null; preferredName?: string | null; queries: string[] },
): Exercise | null {
  const preferred = options.preferredName ? normalizeImportName(stripEquipmentSuffix(options.preferredName)) : null
  const queries = new Set(options.queries.map((query) => normalizeImportName(stripEquipmentSuffix(query))))
  const orderedKeys = new Set(options.queries.map((query) => matchKey(query)).filter(Boolean))
  let best: Exercise | null = null
  let bestScore = -1
  for (const exercise of family) {
    const names = prepareExercise(exercise)
    const score =
      (supportsEquipment(exercise, options.hint) ? 8 : 0) +
      (preferred && names.some((name) => name.full === preferred) ? 4 : 0) +
      (names.some((name) => queries.has(name.full)) ? 2 : 0) +
      // Mots dans le même ordre (« Développé épaules » plutôt qu'« Épaulé-développé »).
      (names.some((name) => orderedKeys.has(name.key)) ? 1.5 : 0) +
      (names.some((name) => name.neutral) ? 1 : 0) +
      (exercise.is_public ? 0.5 : 0)
    if (score > bestScore) {
      best = exercise
      bestScore = score
    }
  }
  return best
}

/** Développe une abréviation en tête de nom (« DC halt incliné » → « développé couché halt incliné »). */
export function expandAbbreviation(rawName: string): string | null {
  const normalized = normalizeImportName(rawName)
  const keys = Object.keys(FR_ABBREVIATIONS)
    .map((key) => [normalizeImportName(key), FR_ABBREVIATIONS[key]!] as const)
    .sort((a, b) => b[0].length - a[0].length)

  for (const [key, expansion] of keys) {
    if (normalized === key || normalized.startsWith(`${key} `)) {
      return `${expansion}${normalized.slice(key.length)}`
    }
  }
  return null
}

/** Jaro-Winkler, 0..1. */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1
  if (!a.length || !b.length) return 0
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const aMatches = new Array<boolean>(a.length).fill(false)
  const bMatches = new Array<boolean>(b.length).fill(false)
  let matches = 0

  for (let i = 0; i < a.length; i += 1) {
    const start = Math.max(0, i - range)
    const end = Math.min(i + range + 1, b.length)
    for (let j = start; j < end; j += 1) {
      if (bMatches[j] || a[i] !== b[j]) continue
      aMatches[i] = true
      bMatches[j] = true
      matches += 1
      break
    }
  }
  if (matches === 0) return 0

  let transpositions = 0
  let k = 0
  for (let i = 0; i < a.length; i += 1) {
    if (!aMatches[i]) continue
    while (!bMatches[k]) k += 1
    if (a[i] !== b[k]) transpositions += 1
    k += 1
  }

  const jaro =
    (matches / a.length + matches / b.length + (matches - transpositions / 2) / matches) / 3
  let prefix = 0
  while (prefix < Math.min(4, a.length, b.length) && a[prefix] === b[prefix]) prefix += 1
  return jaro + prefix * 0.1 * (1 - jaro)
}

/** Part des mots de `from` qui ont un équivalent proche dans `to` (fautes de frappe tolérées). */
function tokenCoverage(from: Iterable<string>, to: Iterable<string>): number {
  const source = [...from]
  const target = [...to]
  if (source.length === 0 || target.length === 0) return 0
  const covered = source.filter((token) => target.some((other) => jaroWinkler(token, other) >= 0.88)).length
  return covered / source.length
}

type PreparedQuery = { tokens: string[]; key: string; sorted: string; full: string; movements: Set<string> }

function prepareQuery(query: string): PreparedQuery {
  const tokens = matchTokens(query)
  return {
    tokens,
    key: tokens.join(' '),
    sorted: [...tokens].sort().join(' '),
    full: normalizeImportName(query),
    movements: movementTokens(tokens),
  }
}

/** La moitié des mots en commun plafonne sous le seuil de confirmation : suggestion seulement. */
const COVERAGE_FLOOR = 0.4

function scorePrepared(query: PreparedQuery, exercise: Exercise): number {
  let best = 0
  for (const name of prepareExercise(exercise)) {
    let score = Math.max(
      jaroWinkler(query.key, name.key),
      jaroWinkler(query.sorted, name.sorted),
      jaroWinkler(query.full, name.full),
    )
    const coverage = Math.min(tokenCoverage(query.tokens, name.tokens), tokenCoverage(name.tokens, query.tokens))
    score = Math.min(score, COVERAGE_FLOOR + (1 - COVERAGE_FLOOR) * coverage)
    if (movementMismatch(query.movements, movementTokens(name.tokens))) score *= MOVEMENT_MISMATCH_FACTOR
    best = Math.max(best, score)
  }
  return best
}

/**
 * Score entre un nom lu et un exercice (0..1) : max sur name / name_fr, en
 * Jaro-Winkler sur la clé ordonnée, la clé triée et le nom complet.
 * Plafonné par la part de mots communs (« Zzkx Wombat Press » ≠ « Press »)
 * et réduit si les mouvements diffèrent (« Leg Curl » ≠ « Leg Press »).
 */
export function scoreExercise(query: string, exercise: Exercise): number {
  return scorePrepared(prepareQuery(query), exercise)
}

function pickEquipment(
  exercise: Exercise,
  imported: Pick<ImportedExercise, 'equipment_hint' | 'raw_name'>,
  preferred?: string | null,
) {
  const options = exercise.equipment_options ?? []
  const hint =
    preferred ??
    imported.equipment_hint ??
    detectEquipmentHint(imported.raw_name) ??
    inferEquipmentFromLegacyName(imported.raw_name)
  if (hint && (options.length === 0 ? exercise.equipment === hint : options.includes(hint))) {
    return hint
  }
  return defaultLineEquipment(exercise)
}

/** Équipement de la ligne quand l'utilisateur choisit lui-même l'exercice. */
export function equipmentForChoice(
  exercise: Exercise,
  rawName: string,
  equipmentHint: ImportedExercise['equipment_hint'] = null,
) {
  return pickEquipment(exercise, { raw_name: rawName, equipment_hint: equipmentHint })
}

/**
 * Exercice perso créé depuis un nom lu : mouvement nu (« Dumbbell Curl » → « Curl »),
 * l'équipement va sur la ligne. Base actuelle : pas de barre EZ / guidée / trap bar.
 */
export function placeholderExerciseInput(rawName: string, equipmentHint: string | null = null) {
  const canonical = canonicalizeExerciseName(rawName)
  return {
    name: (canonical.protected ? rawName : canonical.name || rawName).trim().slice(0, 120),
    muscle_group: 'other',
    equipment: toCurrentSchemaEquipment(equipmentHint ?? detectEquipmentHint(rawName) ?? 'other'),
    is_public: false,
  }
}

function sure(
  exercise: Exercise,
  imported: Pick<ImportedExercise, 'equipment_hint' | 'raw_name'>,
  via: ExerciseResolution['via'],
  equipment?: string | null,
): ExerciseResolution {
  return {
    status: 'sure',
    exercise,
    equipment: equipment ?? pickEquipment(exercise, imported),
    candidates: [{ exercise, score: 1 }],
    via,
  }
}

export function rankCandidates(query: string, catalog: Exercise[], limit = 3) {
  const prepared = prepareQuery(query)
  return catalog
    .map((exercise) => ({ exercise, score: scorePrepared(prepared, exercise) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export function resolveImportedExercise(
  imported: Pick<ImportedExercise, 'raw_name' | 'normalized_name_en' | 'equipment_hint'>,
  catalog: Exercise[],
  aliases: ImportAlias[] = [],
  mergeMap: ExerciseMergeMap = getCurrentExerciseMergeMap(),
): ExerciseResolution {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]))
  const aliasKey = normalizeImportName(imported.raw_name)

  // Alias vers une fiche fusionnée depuis (copie locale, ou serveur pas encore relu) :
  // la fiche gardée, avec l'équipement de l'ancienne fiche si l'alias n'en fixait pas.
  const alias = aliases.find((item) => item.alias_normalized === aliasKey)
  const aliasExercise = alias
    ? (byId.get(alias.exercise_id) ?? byId.get(resolveMergeRoot(alias.exercise_id, mergeMap)))
    : undefined
  if (alias && aliasExercise) {
    const mergedEquipment =
      aliasExercise.id === alias.exercise_id ? null : (mergeMap.get(alias.exercise_id)?.oldEquipment ?? null)
    const writtenEquipment = imported.equipment_hint ?? detectEquipmentHint(imported.raw_name)
    return sure(
      aliasExercise,
      imported,
      'alias',
      alias.equipment ?? pickEquipment(aliasExercise, imported, writtenEquipment ?? mergedEquipment),
    )
  }

  const queries = [imported.raw_name, imported.normalized_name_en].filter(
    (value): value is string => Boolean(value?.trim()),
  )
  const hint =
    imported.equipment_hint ?? detectEquipmentHint(imported.raw_name) ?? inferEquipmentFromLegacyName(imported.raw_name)

  // 1. Nom identique au catalogue (casse et accents ignorés, équipement compris).
  const normalizedQueries = new Set(queries.map((query) => normalizeImportName(query)))
  const exactName = catalog.find((exercise) =>
    [exercise.name, exercise.name_fr].some((name) => name && normalizedQueries.has(normalizeImportName(name))),
  )
  if (exactName) return sure(exactName, imported, 'exact')

  // 2. Dictionnaire des noms Hevy / Strong courants, puis 3. même mouvement :
  // l'équipement se règle sur la ligne (« DC haltères », « Curl (barbell) »),
  // pluriels, mots soudés et ordre des mots ignorés (« Pull-Ups » = « Pull Up »).
  const targets = queries.map((query) => lookupDictionaryTargets(query)).find(Boolean) ?? []
  let dictionaryPick: Exercise | null = null
  for (const target of targets) {
    dictionaryPick = pickInFamily(movementFamily([target], catalog), { hint, preferredName: target, queries })
    if (dictionaryPick) break
  }
  const movementPick = pickInFamily(movementFamily(queries, catalog), { hint, queries })
  // Mouvement net (équipement lu pris en charge, ou nom sans équipement) d'abord ;
  // sinon le dictionnaire (« Crunch » → Crunch abdominal plutôt que Crunch à la poulie).
  // Un nom nu ne passe pas devant le dictionnaire quand seul ce dernier prend l'équipement lu
  // (« Seated Cable Row - V Grip » : Seated Row à la poulie, pas la variante à l'élastique).
  const dictionaryTakesHint = dictionaryPick != null && supportsEquipment(dictionaryPick, hint)
  const movementIsClean =
    movementPick != null &&
    (supportsEquipment(movementPick, hint) ||
      (!dictionaryTakesHint && prepareExercise(movementPick).some((name) => name.neutral)))
  if (movementPick && movementIsClean) return sure(movementPick, imported, 'exact')
  if (dictionaryPick) return sure(dictionaryPick, imported, 'dictionary')
  if (movementPick) return sure(movementPick, imported, 'exact')

  const expanded = expandAbbreviation(imported.raw_name)
  if (expanded) {
    const exact = resolveHevyExerciseMatch(expanded, catalog)
    if (exact) return sure(exact.exercise, imported, 'abbreviation')
    const ranked = rankCandidates(expanded, catalog)
    if (ranked[0] && ranked[0].score >= SURE_SCORE && ranked[0].score - (ranked[1]?.score ?? 0) >= SURE_GAP) {
      return sure(ranked[0].exercise, imported, 'abbreviation')
    }
  }

  const fuzzyQueries = [expanded, ...queries].filter(Boolean) as string[]
  const scores = new Map<string, ExerciseCandidate>()
  for (const query of fuzzyQueries) {
    for (const candidate of rankCandidates(query, catalog, 5)) {
      const existing = scores.get(candidate.exercise.id)
      if (!existing || existing.score < candidate.score) scores.set(candidate.exercise.id, candidate)
    }
  }
  const ranked = [...scores.values()].sort((a, b) => b.score - a.score).slice(0, 3)
  const [first, second] = ranked

  if (first && first.score >= SURE_SCORE && first.score - (second?.score ?? 0) >= SURE_GAP) {
    return { ...sure(first.exercise, imported, 'fuzzy'), candidates: ranked }
  }

  if (first && first.score >= CONFIRM_SCORE) {
    return {
      status: 'confirm',
      exercise: first.exercise,
      equipment: pickEquipment(first.exercise, imported),
      candidates: ranked,
      via: 'fuzzy',
    }
  }

  return { status: 'unknown', exercise: null, equipment: null, candidates: ranked, via: 'none' }
}

/** Mode de suivi déduit des séries : distance → cardio, durée → timed / loaded_timed. */
export function inferTrackingMode(
  sets: Array<{ duration_seconds: number | null; distance_m: number | null; weight_kg: number | null; reps: number | null }>,
  fallback: string | null | undefined,
): string | null {
  if (sets.length === 0) return fallback ?? null
  if (sets.some((set) => set.distance_m != null)) return 'cardio'
  const timed = sets.every((set) => set.duration_seconds != null && set.reps == null)
  if (timed) {
    return sets.some((set) => set.weight_kg != null) ? 'loaded_timed' : 'timed'
  }
  return fallback ?? null
}
