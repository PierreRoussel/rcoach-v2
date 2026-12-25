/**
 * Quelle mesure suivre pour un exercice (SPEC-ATH-024) : charge, reps, durée ou distance,
 * d'après les séries réellement enregistrées et non d'après le réglage de l'exercice.
 */
import { estimateOneRepMax } from '@/lib/stats/strength-benchmarks'
import { getExerciseTrackingKind } from '@/lib/workout/exercise-tracking'
import {
  formatDurationClock,
  formatSetPerformanceSummary,
} from '@/lib/workout/format-set-performance'

export type MetricSet = {
  set_type: string
  weight_kg: number | null
  reps: number | null
  rpe?: number | null
  duration_seconds?: number | null
  distance_km?: number | null
}

type MetricLine = {
  equipment?: string | null
  tracking_mode?: string | null
  exercise?: {
    name: string
    equipment?: string | null
    tracking_mode?: string | null
    is_public?: boolean
    forked_from?: { name: string; is_public: boolean } | null
  } | null
}

/** Série de travail : hors échauffement, avec des reps, une durée ou une distance. */
export function isWorkingSet(
  set: Pick<MetricSet, 'set_type' | 'reps' | 'duration_seconds' | 'distance_km'>,
): boolean {
  return (
    set.set_type !== 'warmup' &&
    ((set.reps ?? 0) > 0 || (set.duration_seconds ?? 0) > 0 || (set.distance_km ?? 0) > 0)
  )
}

export type SetKind = 'load' | 'reps' | 'duration' | 'distance'

/** Type d'une série de travail ; null pour un échauffement ou une série vide. */
export function setKindOf(set: MetricSet): SetKind | null {
  if (!isWorkingSet(set)) return null
  if ((set.reps ?? 0) > 0) return (set.weight_kg ?? 0) > 0 ? 'load' : 'reps'
  return (set.duration_seconds ?? 0) > 0 ? 'duration' : 'distance'
}

/** Tractions et dips : tout le corps est soulevé, un 1RM calculé sur le lest seul serait faux. */
const FULL_BODYWEIGHT_EXERCISES: ReadonlySet<string> = new Set([
  'Pull Up',
  'Pull-ups',
  'Pull-Ups (Neutral Grip)',
  'Pull-Ups (Wide Grip)',
  'Wide Pull Up',
  'Chin Up',
  'Chin-ups',
  'Reverse-grip pull-ups',
  'Dip',
  'Triceps Dip',
  'Ring Dips',
])

/** Exercice public de la liste, ou copie modifiée de l'un d'eux. */
export function liftsFullBodyweight(exercise: MetricLine['exercise']): boolean {
  if (!exercise) return false
  if (exercise.forked_from?.is_public && FULL_BODYWEIGHT_EXERCISES.has(exercise.forked_from.name)) {
    return true
  }
  // `is_public` absent (séance partagée, ancien cache) : le nom suffit.
  return exercise.is_public !== false && FULL_BODYWEIGHT_EXERCISES.has(exercise.name)
}

function lineTrackingKind(line: MetricLine) {
  return getExerciseTrackingKind({
    name: line.exercise?.name ?? '',
    equipment: line.equipment ?? line.exercise?.equipment ?? null,
    tracking_mode: line.tracking_mode ?? line.exercise?.tracking_mode ?? null,
  })
}

/** Sur ces lignes, une charge est un lest ajouté au poids du corps. */
export function hasAddedLoad(line: MetricLine): boolean {
  return line.exercise != null && lineTrackingKind(line) === 'bodyweight'
}

/** Exercice en reps au poids du corps. Assistance exclue : l'aide n'est pas enregistrée. */
export function isBodyweightRepsLine(line: MetricLine): boolean {
  if (!line.exercise || /assist/i.test(line.exercise.name)) return false
  const kind = lineTrackingKind(line)
  if (kind === 'timed' || kind === 'loaded_timed' || kind === 'cardio') return false
  return kind === 'bodyweight' || (line.equipment ?? line.exercise.equipment) === 'bodyweight'
}

/** « 8 × +20 kg » pour un lest, « 8x20kg » pour une charge. */
export function formatLineSetSummary(
  set: Omit<MetricSet, 'set_type'>,
  line: MetricLine,
  options?: { includeRpe?: boolean },
): string | null {
  return formatSetPerformanceSummary(set, { ...options, addedLoad: hasAddedLoad(line) })
}

// ---------------------------------------------------------------------------
// Mesures
// ---------------------------------------------------------------------------

export const EXERCISE_METRICS = [
  'oneRm',
  'addedLoad',
  'maxReps',
  'totalReps',
  'duration',
  'distance',
] as const

export type ExerciseMetric = (typeof EXERCISE_METRICS)[number]

export const EXERCISE_METRIC_LABELS: Record<ExerciseMetric, string> = {
  oneRm: '1RM estimé',
  addedLoad: 'Lest max',
  maxReps: 'Max de reps',
  totalReps: 'Reps totales',
  duration: 'Durée max',
  distance: 'Distance',
}

export const EXERCISE_METRIC_DESCRIPTIONS: Record<ExerciseMetric, string> = {
  oneRm: 'Évolution du 1RM estimé par séance.',
  addedLoad: 'Lest le plus lourd de chaque séance.',
  maxReps: 'Meilleure série sans charge de chaque séance.',
  totalReps: 'Total des reps de travail de chaque séance.',
  duration: 'Série la plus longue de chaque séance.',
  distance: 'Distance totale de chaque séance.',
}

/** Au-delà, un 1RM estimé est trop imprécis pour être présenté sans réserve. */
export const RELIABLE_ONE_RM_MAX_REPS = 12

export type MetricValue<S extends MetricSet = MetricSet> = {
  value: number
  /** Série qui donne la valeur ; null pour un total. */
  set: S | null
}

function bestBy<S extends MetricSet>(
  sets: readonly S[],
  score: (set: S) => number,
): MetricValue<S> | null {
  let best: MetricValue<S> | null = null
  for (const set of sets) {
    const value = score(set)
    if (value > 0 && (!best || value > best.value)) best = { value, set }
  }
  return best
}

function total(value: number): MetricValue<never> | null {
  return value > 0 ? { value: Math.round(value * 100) / 100, set: null } : null
}

/** Valeur d'une mesure sur un groupe de séries (une séance, ou une moitié de période). */
export function metricValue<S extends MetricSet>(
  metric: ExerciseMetric,
  sets: readonly S[],
): MetricValue<S> | null {
  const ofKind = (kind: SetKind) => sets.filter((set) => setKindOf(set) === kind)
  switch (metric) {
    case 'oneRm':
      return bestBy(ofKind('load'), (set) => estimateOneRepMax(set.weight_kg!, set.reps!))
    case 'addedLoad': {
      // À lest égal, la série avec le plus de reps.
      const byReps = ofKind('load').sort((left, right) => right.reps! - left.reps!)
      return bestBy(byReps, (set) => set.weight_kg!)
    }
    case 'maxReps':
      return bestBy(ofKind('reps'), (set) => set.reps!)
    case 'totalReps':
      return total(sets.filter(isWorkingSet).reduce((sum, set) => sum + (set.reps ?? 0), 0))
    case 'duration':
      return bestBy(sets.filter(isWorkingSet), (set) => set.duration_seconds ?? 0)
    case 'distance':
      return total(sets.filter(isWorkingSet).reduce((sum, set) => sum + (set.distance_km ?? 0), 0))
  }
}

/** Série la plus parlante d'une séance : charge, sinon reps, durée ou distance. */
export function highlightSet<S extends MetricSet>(
  sets: readonly S[],
  fullBodyweight: boolean,
): S | null {
  const best =
    metricValue(fullBodyweight ? 'addedLoad' : 'oneRm', sets) ??
    metricValue('maxReps', sets) ??
    metricValue('duration', sets) ??
    bestBy(sets.filter(isWorkingSet), (set) => set.distance_km ?? 0)
  return best?.set ?? null
}

export type ExerciseMetricTabs = {
  metrics: ExerciseMetric[]
  /** Onglet du type de série le plus fréquent ; null sans série. */
  defaultMetric: ExerciseMetric | null
}

/** Onglets qui ont des données. `sessions` : séries par séance, de la plus ancienne à la plus récente. */
export function resolveMetricTabs(
  sessions: ReadonlyArray<readonly MetricSet[]>,
  fullBodyweight: boolean,
): ExerciseMetricTabs {
  const counts = new Map<SetKind, { count: number; lastSession: number }>()
  sessions.forEach((sets, session) => {
    for (const set of sets) {
      const kind = setKindOf(set)
      if (kind) counts.set(kind, { count: (counts.get(kind)?.count ?? 0) + 1, lastSession: session })
    }
  })
  const all = sessions.flat()
  const loadMetric: ExerciseMetric = fullBodyweight ? 'addedLoad' : 'oneRm'
  const metrics = EXERCISE_METRICS.filter((metric) => {
    if (metric === 'oneRm' || metric === 'addedLoad') return metric === loadMetric && counts.has('load')
    if (metric === 'totalReps') return counts.has('reps')
    return metricValue(metric, all) != null
  })

  const [dominant] = [...counts].sort(
    ([, left], [, right]) => right.count - left.count || right.lastSession - left.lastSession,
  )
  const metricOfKind: Record<SetKind, ExerciseMetric> = {
    load: loadMetric,
    reps: 'maxReps',
    duration: 'duration',
    distance: 'distance',
  }
  return { metrics, defaultMetric: dominant ? metricOfKind[dominant[0]] : null }
}

const NUMBER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const DISTANCE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

export function formatReps(value: number): string {
  return `${NUMBER.format(value)} rep${value > 1 ? 's' : ''}`
}

/** Valeur avec son unité : « 82,5 kg », « +20 kg », « 14 reps », « 1:10 », « 5,2 km ». */
export function formatMetricValue(metric: ExerciseMetric, value: number): string {
  switch (metric) {
    case 'oneRm':
      return `${NUMBER.format(value)} kg`
    case 'addedLoad':
      return `+${NUMBER.format(value)} kg`
    case 'maxReps':
    case 'totalReps':
      return formatReps(value)
    case 'duration':
      return formatDurationClock(value)
    case 'distance':
      return `${DISTANCE.format(value)} km`
  }
}

/** Écart signé, dans la même unité : « +2 reps », « −5 kg », « +15 s ». */
export function formatMetricDelta(metric: ExerciseMetric, delta: number): string {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : ''
  return `${sign}${formatMetricValue(metric === 'addedLoad' ? 'oneRm' : metric, Math.abs(delta))}`
}
