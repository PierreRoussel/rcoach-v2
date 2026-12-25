import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import { workoutLineEquipment } from '@/lib/stats/exercise-progression'
import {
  REFERENCE_PERCENTILES,
  STRENGTH_REFERENCES,
  type StrengthLift,
  type StrengthSex,
  type StrengthTable,
} from '@/lib/strength/strength-reference'

/** Niveaux du plus bas au plus haut ; le rang donne le nombre de segments pleins (1 à 6). */
export const STRENGTH_LEVELS = [
  { id: 'beginner', label: 'Débutant' },
  { id: 'novice', label: 'Novice' },
  { id: 'intermediate', label: 'Intermédiaire' },
  { id: 'advanced', label: 'Avancé' },
  { id: 'expert', label: 'Expert' },
  { id: 'elite', label: 'Élite' },
] as const

export const STRENGTH_LIFTS: readonly StrengthLift[] = ['squat', 'bench', 'deadlift']

export const STRENGTH_LIFT_LABELS: Record<StrengthTable, string> = {
  squat: 'Squat',
  bench: 'Développé couché',
  deadlift: 'Soulevé de terre',
  total: 'Total',
}

/** Noms exacts du catalogue public ; le premier est le nom principal du mouvement. */
export const STRENGTH_LIFT_EXERCISES: Record<StrengthLift, readonly string[]> = {
  squat: ['Squat', 'Full Squat'],
  bench: ['Bench Press', 'Pause Bench'],
  deadlift: ['Deadlift', 'Sumo Deadlift'],
}

export const STRENGTH_EXERCISE_NAMES = Object.values(STRENGTH_LIFT_EXERCISES).flat()

export const STRENGTH_MAX_REPS = 10
export const STRENGTH_WINDOW_MONTHS = 12
export const MIN_STRENGTH_AGE = 18
const REFERENCE_MAX_AGE = 39
const STALE_WEIGHT_DAYS = 90
/** Sous ce percentile, aucun classement n'est affiché. */
const MIN_RANKED_PERCENTILE = 25
const MAX_PERCENTILE = REFERENCE_PERCENTILES[REFERENCE_PERCENTILES.length - 1]!
const DAY_MS = 86_400_000

const MEDIAN_COLUMN = REFERENCE_PERCENTILES.indexOf(50)
const ELITE_COLUMN = REFERENCE_PERCENTILES.indexOf(90)

/** Percentiles (kg) de la table à ce poids de corps : colonnes de `REFERENCE_PERCENTILES`. */
export function referenceRow(table: StrengthTable, sex: StrengthSex, bodyweightKg: number): number[] {
  const { bodyweightKg: grid, kg } = STRENGTH_REFERENCES[sex][table]
  const last = grid.length - 1
  if (bodyweightKg <= grid[0]!) {
    const scale = (bodyweightKg / grid[0]!) ** (2 / 3)
    return kg[0]!.map((value) => value * scale)
  }
  if (bodyweightKg >= grid[last]!) {
    return [...kg[last]!]
  }
  const upper = grid.findIndex((weight) => weight > bodyweightKg)
  const ratio = (bodyweightKg - grid[upper - 1]!) / (grid[upper]! - grid[upper - 1]!)
  return kg[upper - 1]!.map((value, column) => value + ratio * (kg[upper]![column]! - value))
}

/** 0,5 kg supérieur ; l'arrondi intérieur absorbe les erreurs de virgule flottante. */
function roundUpToHalfKg(value: number) {
  return Math.ceil(Math.round(value * 2 * 1e6) / 1e6) / 2
}

/** Charge minimale de chaque niveau, dans l'ordre de `STRENGTH_LEVELS`. */
export function levelThresholds(row: readonly number[]): number[] {
  const median = row[MEDIAN_COLUMN]!
  // 40, 60 et 80 % de la médiane : convention RCoach. Médiane et percentile 90 : données.
  return [0, median * 0.4, median * 0.6, median * 0.8, median, row[ELITE_COLUMN]!].map(roundUpToHalfKg)
}

/** Percentile entier (5 à 95) parmi les compétiteurs ; null sous le percentile 5. */
function percentileFor(oneRmKg: number, row: readonly number[]): number | null {
  if (oneRmKg < row[0]!) {
    return null
  }
  const upper = row.findIndex((value) => value > oneRmKg)
  if (upper === -1) {
    return MAX_PERCENTILE
  }
  const low = REFERENCE_PERCENTILES[upper - 1]!
  const high = REFERENCE_PERCENTILES[upper]!
  const ratio = (oneRmKg - row[upper - 1]!) / (row[upper]! - row[upper - 1]!)
  return Math.floor(low + ratio * (high - low) + 1e-9)
}

export type StrengthRating = {
  /** Index dans `STRENGTH_LEVELS`. */
  levelIndex: number
  label: string
  next: { label: string; kg: number } | null
  percentile: number | null
}

export function rateStrength(
  table: StrengthTable,
  sex: StrengthSex,
  bodyweightKg: number,
  oneRmKg: number,
): StrengthRating {
  const row = referenceRow(table, sex, bodyweightKg)
  const thresholds = levelThresholds(row)
  const levelIndex = thresholds.filter((threshold) => oneRmKg >= threshold).length - 1
  const next = STRENGTH_LEVELS[levelIndex + 1]
  return {
    levelIndex,
    label: STRENGTH_LEVELS[levelIndex]!.label,
    next: next ? { label: next.label, kg: thresholds[levelIndex + 1]! } : null,
    percentile: percentileFor(oneRmKg, row),
  }
}

/**
 * « Plus fort que 27 % des compétiteurs » ou « Top 10 % des compétiteurs ».
 * Toujours « compétiteurs » : la source ne décrit ni les pratiquants ni la population.
 */
export function strengthRankingLabel(percentile: number | null): string | null {
  if (percentile == null || percentile < MIN_RANKED_PERCENTILE) {
    return null
  }
  return percentile >= 90
    ? `Top ${100 - percentile}\u00a0% des compétiteurs`
    : `Plus fort que ${percentile}\u00a0% des compétiteurs`
}

export function formatStrengthKg(value: number) {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: 1 }).replace(/\u202f/g, '\u00a0')
}

type StrengthExercise = {
  id: string
  name: string
  equipment: string | null
  is_public: boolean
  forked_from?: { name: string; is_public: boolean } | null
}

/** Ligne de séance lue par `LIST_STRENGTH_LEVEL_SETS`. */
export type StrengthLine = {
  id: string
  equipment: string | null
  workout: { id: string; started_at: string }
  exercise: StrengthExercise | null
  sets: Array<{ id: string; weight_kg: number | null; reps: number | null; set_type: string }>
}

/** Nom catalogue de l'exercice ; une copie modifiée compte comme son original public. */
export function strengthCatalogName(
  exercise: Pick<StrengthExercise, 'name' | 'is_public' | 'forked_from'>,
): string | null {
  if (exercise.forked_from?.is_public && STRENGTH_EXERCISE_NAMES.includes(exercise.forked_from.name)) {
    return exercise.forked_from.name
  }
  // Un exercice personnel ne compte pas, même s'il porte le même nom.
  return exercise.is_public && STRENGTH_EXERCISE_NAMES.includes(exercise.name) ? exercise.name : null
}

export function strengthLiftOf(catalogName: string | null): StrengthLift | null {
  if (!catalogName) {
    return null
  }
  return STRENGTH_LIFTS.find((lift) => STRENGTH_LIFT_EXERCISES[lift].includes(catalogName)) ?? null
}

export type StrengthSet = {
  id: string
  lift: StrengthLift
  workoutId: string
  date: string
  catalogName: string
  exercise: { id: string; name: string }
  weightKg: number
  reps: number
  oneRmKg: number
}

export function strengthWindowStart(now: Date) {
  const start = new Date(now)
  start.setMonth(start.getMonth() - STRENGTH_WINDOW_MONTHS)
  return start
}

/** Séries qui comptent pour le niveau (barre, 1 à 10 répétitions, 12 derniers mois). */
export function collectStrengthSets(lines: readonly StrengthLine[], now: Date): StrengthSet[] {
  const since = strengthWindowStart(now).getTime()
  const collected: StrengthSet[] = []
  for (const line of lines) {
    const catalogName = line.exercise ? strengthCatalogName(line.exercise) : null
    const lift = strengthLiftOf(catalogName)
    if (!line.exercise || !catalogName || !lift) continue
    if (new Date(line.workout.started_at).getTime() < since) continue
    if (workoutLineEquipment(line) !== 'barbell') continue
    for (const set of line.sets) {
      const weightKg = Number(set.weight_kg)
      const reps = Number(set.reps)
      if (set.set_type !== 'normal' && set.set_type !== 'failure') continue
      if (!(weightKg > 0) || !(reps >= 1 && reps <= STRENGTH_MAX_REPS)) continue
      collected.push({
        id: set.id,
        lift,
        workoutId: line.workout.id,
        date: line.workout.started_at,
        catalogName,
        exercise: { id: line.exercise.id, name: line.exercise.name },
        weightKg,
        reps,
        oneRmKg: estimateOneRepMax(weightKg, reps),
      })
    }
  }
  return collected
}

export type WeighIn = { weight_kg: number; logged_at: string }

/** Pesée la plus proche de la date, avant ou après ; l'ordre de la liste est indifférent. */
export function nearestWeighIn(entries: readonly WeighIn[], date: string) {
  const target = new Date(date).getTime()
  let best: { bodyweightKg: number; loggedAt: string; gapDays: number } | null = null
  for (const entry of entries) {
    const bodyweightKg = Number(entry.weight_kg)
    if (!(bodyweightKg > 0)) continue
    const gapDays = Math.abs(new Date(entry.logged_at).getTime() - target) / DAY_MS
    if (!best || gapDays < best.gapDays || (gapDays === best.gapDays && entry.logged_at > best.loggedAt)) {
      best = { bodyweightKg, loggedAt: entry.logged_at, gapDays }
    }
  }
  return best
}

export type StrengthLiftResult = StrengthSet & {
  weighIn: { bodyweightKg: number; loggedAt: string; gapDays: number } | null
  rating: StrengthRating | null
}

export type StrengthLevels = {
  lifts: Record<StrengthLift, StrengthLiftResult | null>
  total: { oneRmKg: number; rating: StrengthRating | null } | null
  /** Séries au-dessus de la meilleure performance connue à ce gabarit, la plus récente d'abord. */
  ignored: StrengthSet[]
  sex: StrengthSex | null
  missing: { sex: boolean; weight: boolean }
  isMinor: boolean
  isAboveReferenceAge: boolean
  /** Pesée éloignée de plus de 90 jours de la série qu'elle sert à classer. */
  staleWeighInDate: string | null
  /** Poids de corps utilisés, du plus léger au plus lourd (sans doublon). */
  bodyweightsKg: number[]
}

export function computeStrengthLevels(input: {
  lines: readonly StrengthLine[]
  weighIns: readonly WeighIn[]
  sex: StrengthSex | null
  age: number | null
  now: Date
}): StrengthLevels {
  const { sex, age, weighIns } = input
  const isMinor = age != null && age < MIN_STRENGTH_AGE
  const lifts: StrengthLevels['lifts'] = { squat: null, bench: null, deadlift: null }
  const bestScores: Record<StrengthLift, number> = { squat: 0, bench: 0, deadlift: 0 }
  const ignored: StrengthSet[] = []

  for (const set of collectStrengthSets(input.lines, input.now)) {
    const weighIn = nearestWeighIn(weighIns, set.date)
    let rating: StrengthRating | null = null
    // Sans sexe ou sans poids, seul le 1RM permet de départager les séries.
    let score = set.oneRmKg
    if (sex && weighIn) {
      const { maxScore } = STRENGTH_REFERENCES[sex][set.lift]
      if (set.oneRmKg > maxScore * weighIn.bodyweightKg ** (2 / 3)) {
        ignored.push(set)
        continue
      }
      score = set.oneRmKg / referenceRow(set.lift, sex, weighIn.bodyweightKg)[MEDIAN_COLUMN]!
      if (!isMinor) {
        rating = rateStrength(set.lift, sex, weighIn.bodyweightKg, set.oneRmKg)
      }
    }
    const current = lifts[set.lift]
    const isBetter =
      !current ||
      score > bestScores[set.lift] ||
      (score === bestScores[set.lift] && new Date(set.date) > new Date(current.date))
    if (isBetter) {
      bestScores[set.lift] = score
      lifts[set.lift] = { ...set, weighIn, rating }
    }
  }

  const results = STRENGTH_LIFTS.flatMap((lift) => lifts[lift] ?? [])
  const newestFirst = (left: StrengthSet, right: StrengthSet) =>
    new Date(right.date).getTime() - new Date(left.date).getTime()

  let total: StrengthLevels['total'] = null
  if (results.length === STRENGTH_LIFTS.length) {
    const oneRmKg = Math.round(results.reduce((sum, result) => sum + result.oneRmKg, 0) * 10) / 10
    const { weighIn } = [...results].sort(newestFirst)[0]!
    total = {
      oneRmKg,
      rating:
        sex && weighIn && !isMinor ? rateStrength('total', sex, weighIn.bodyweightKg, oneRmKg) : null,
    }
  }

  const used = results.flatMap((result) => (result.rating && result.weighIn ? [result.weighIn] : []))
  const farthest = [...used].sort((left, right) => right.gapDays - left.gapDays)[0]

  return {
    lifts,
    total,
    ignored: ignored.sort(newestFirst),
    sex,
    missing: { sex: sex == null, weight: !weighIns.some((entry) => Number(entry.weight_kg) > 0) },
    isMinor,
    isAboveReferenceAge: age != null && age > REFERENCE_MAX_AGE,
    staleWeighInDate: farthest && farthest.gapDays > STALE_WEIGHT_DAYS ? farthest.loggedAt : null,
    bodyweightsKg: [...new Set(used.map((weighIn) => weighIn.bodyweightKg))].sort((a, b) => a - b),
  }
}
