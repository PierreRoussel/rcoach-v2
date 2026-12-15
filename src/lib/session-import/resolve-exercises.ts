/**
 * Résolution d'un exercice lu (« DC halt incliné ») vers le catalogue.
 * Ordre : alias utilisateur → exact (resolveHevyExerciseMatch) → abréviations FR → flou.
 */
import type { Exercise } from '@/lib/graphql/operations'
import { defaultLineEquipment } from '@/lib/workout/exercise-instance-key'
import {
  inferEquipmentFromLegacyName,
  resolveHevyExerciseMatch,
} from '@/lib/workout/exercise-merge-map'
import type { ImportedExercise } from '@/lib/session-import/schema'
import { stripEquipmentSuffix } from '@/lib/workout/exercise-equipment-family'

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
  via: 'alias' | 'exact' | 'abbreviation' | 'fuzzy' | 'none'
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
  [/\b(barre|barbell|bb)\b/, 'barbell'],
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
  return value.replace(/\b(avec|aux?|a la|au|en|with|the)\b/g, ' ').replace(/\s+/g, ' ').trim()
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

/** Score entre un nom lu et un exercice : max sur name / name_fr, avec et sans équipement. */
export function scoreExercise(query: string, exercise: Exercise): number {
  const base = stripEquipmentWords(normalizeImportName(query))
  const names = [exercise.name, exercise.name_fr].filter(Boolean) as string[]
  let best = 0
  for (const name of names) {
    const normalized = normalizeImportName(stripEquipmentSuffix(name))
    const stripped = stripEquipmentWords(normalized)
    best = Math.max(best, jaroWinkler(base, stripped), jaroWinkler(normalizeImportName(query), normalized))
  }
  return best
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
  return catalog
    .map((exercise) => ({ exercise, score: scoreExercise(query, exercise) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export function resolveImportedExercise(
  imported: Pick<ImportedExercise, 'raw_name' | 'normalized_name_en' | 'equipment_hint'>,
  catalog: Exercise[],
  aliases: ImportAlias[] = [],
): ExerciseResolution {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]))
  const aliasKey = normalizeImportName(imported.raw_name)

  const alias = aliases.find((item) => item.alias_normalized === aliasKey)
  const aliasExercise = alias ? byId.get(alias.exercise_id) : undefined
  if (alias && aliasExercise) {
    return sure(aliasExercise, imported, 'alias', alias.equipment ?? pickEquipment(aliasExercise, imported))
  }

  const queries = [imported.raw_name, imported.normalized_name_en].filter(
    (value): value is string => Boolean(value?.trim()),
  )
  for (const query of queries) {
    const match = resolveHevyExerciseMatch(query, catalog)
    if (match) return sure(match.exercise, imported, 'exact', pickEquipment(match.exercise, imported))
  }

  // L'équipement se règle sur la ligne : « DC haltères », « Curl (barbell) » ou
  // « Rowing barre » correspondent à l'exercice sans mention d'équipement.
  const baseQueries = queries.map((query) => equipmentFreeName(query)).filter(Boolean)
  const exactBase = catalog.filter((exercise) =>
    [exercise.name, exercise.name_fr]
      .filter((name): name is string => Boolean(name))
      .some((name) => baseQueries.includes(equipmentFreeName(name))),
  )
  if (exactBase.length > 0) {
    const hint = detectEquipmentHint(imported.raw_name)
    const best =
      exactBase.find((exercise) => hint && (exercise.equipment_options ?? [exercise.equipment]).includes(hint)) ??
      exactBase[0]!
    return sure(best, imported, 'exact')
  }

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
