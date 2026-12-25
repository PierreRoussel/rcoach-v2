import {
  endOfMonth,
  endOfYear,
  isAfter,
  isBefore,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfYear,
  subMonths,
} from 'date-fns'

import type { WorkoutSummary } from '@/lib/graphql/operations'
import {
  formatLineSetSummary,
  formatMetricValue,
  highlightSet,
  isWorkingSet,
  liftsFullBodyweight,
  metricValue,
  RELIABLE_ONE_RM_MAX_REPS,
  resolveMetricTabs,
  type ExerciseMetric,
} from '@/lib/stats/exercise-metric'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'

export type StatsPeriod = '3m' | 'month' | 'year' | 'all'

export type PeriodRange = {
  start: Date | null
  end: Date
}

/** Perf récente d'un mouvement pour un équipement donné. */
export type ExerciseEquipmentPerformance = {
  equipment: string
  sessionCount: number
  lastDate: string
  currentPerformance: string | null
}

export type ExerciseCatalogEntry = {
  exerciseId: string
  name: string
  nameFr?: string | null
  muscleGroup: string | null
  equipment: string | null
  /** Séances distinctes (deux lignes dans la même séance = 1). */
  sessionCount: number
  lastDate: string
  currentPerformance: string | null
  /** Une entrée par équipement utilisé, la plus récente d'abord. */
  equipmentPerformances?: ExerciseEquipmentPerformance[]
}

/** Mouvement seul (`string`) ou instance (mouvement × équipement). */
export type ExerciseStatsTarget =
  | string
  | { exerciseId: string; equipment?: string | null }

function resolveTarget(target: ExerciseStatsTarget): {
  exerciseId: string
  equipment: string | null
} {
  if (typeof target === 'string') {
    return { exerciseId: target, equipment: null }
  }
  return {
    exerciseId: target.exerciseId,
    equipment: target.equipment ? normalizeInstanceEquipment(target.equipment) : null,
  }
}

type WorkoutLine = WorkoutSummary['workout_exercises'][number]
type WorkoutSet = WorkoutLine['sets'][number]

/** Équipement de lecture : ligne, repli catalogue (`other` reste une instance à part). */
export function workoutLineEquipment(line: {
  equipment?: string | null
  exercise: Pick<NonNullable<WorkoutLine['exercise']>, 'equipment'> | null
}): string {
  return normalizeInstanceEquipment(line.equipment ?? line.exercise?.equipment)
}

/** Séries de travail d'un exercice dans une séance, toutes ses lignes réunies. */
export type ExerciseSession = {
  date: string
  workoutId: string
  workoutTitle: string
  /** Première ligne : donne l'exercice et son équipement. */
  line: WorkoutLine
  sets: WorkoutSet[]
}

export type ExerciseTimelinePoint = {
  date: string
  workoutId: string
  workoutTitle: string
  value: number
  /** Série qui donne la valeur, ou total. */
  label: string
  /** 1RM tiré d'une série trop longue pour être précis. */
  isRough: boolean
  maxRpe: number | null
}

type MetricBest = { value: number; label: string }

export type MetricComparison = {
  baseline: MetricBest | null
  current: MetricBest | null
  /** null tant qu'une des deux moitiés est vide. */
  delta: number | null
  deltaPercent: number | null
}

export const HIGH_RPE_THRESHOLD = 8

export type ExerciseProgression = {
  /** Séances de la période, dans l'ordre chronologique. */
  sessions: ExerciseSession[]
  /** Mesures qui ont des données sur la période. */
  metrics: ExerciseMetric[]
  /** Mesure affichée ; null sans série sur la période. */
  metric: ExerciseMetric | null
  timeline: ExerciseTimelinePoint[]
  best: ExerciseTimelinePoint | null
  comparison: MetricComparison
  /** Même comparaison, limitée aux séries à RPE élevé ; null pour une durée ou une distance. */
  highRpeComparison: MetricComparison | null
}

function parseWorkoutDate(value: string): Date {
  return startOfDay(parseISO(value))
}

export function resolvePeriodRange(
  period: StatsPeriod,
  now = new Date(),
): PeriodRange {
  const end = startOfDay(now)

  switch (period) {
    case '3m':
      return { start: startOfDay(subMonths(end, 3)), end }
    case 'month':
      return { start: startOfMonth(end), end: endOfMonth(end) }
    case 'year':
      return { start: startOfYear(end), end: endOfYear(end) }
    case 'all':
    default:
      return { start: null, end }
  }
}

export function isDateInRange(date: Date, range: PeriodRange): boolean {
  if (range.start && isBefore(date, range.start)) {
    return false
  }

  if (isAfter(date, range.end)) {
    return false
  }

  return true
}

/** Séances contenant l'exercice, de la plus ancienne à la plus récente. */
export function buildExerciseSessions(
  workouts: WorkoutSummary[],
  target: ExerciseStatsTarget,
): ExerciseSession[] {
  const { exerciseId, equipment } = resolveTarget(target)
  const sessions: ExerciseSession[] = []
  for (const workout of workouts) {
    const lines = workout.workout_exercises.filter(
      (line) =>
        line.exercise?.id === exerciseId && (!equipment || workoutLineEquipment(line) === equipment),
    )
    const [line] = lines
    if (!line) continue
    sessions.push({
      date: workout.started_at,
      workoutId: workout.id,
      workoutTitle: workout.title,
      line,
      sets: lines.flatMap(({ sets }) =>
        sets.filter(isWorkingSet).sort((left, right) => left.set_index - right.set_index),
      ),
    })
  }
  return sessions.sort((left, right) => Date.parse(left.date) - Date.parse(right.date))
}

/** Équipements utilisés pour un mouvement, le plus récent d'abord. */
export function exerciseEquipmentUsage(
  workouts: WorkoutSummary[],
  exerciseId: string,
): ExerciseEquipmentPerformance[] {
  return buildExerciseCatalog(workouts).find((entry) => entry.exerciseId === exerciseId)
    ?.equipmentPerformances ?? []
}

/**
 * Équipement affiché sur la page stats : `?equipment=` s'il a été utilisé,
 * sinon le dernier utilisé (jamais de 404 pour un équipement abandonné).
 */
export function resolveStatsEquipment(
  usage: readonly ExerciseEquipmentPerformance[],
  requested: string | null | undefined,
): string | null {
  if (requested) {
    const normalized = normalizeInstanceEquipment(requested)
    if (usage.some((entry) => entry.equipment === normalized)) {
      return normalized
    }
  }
  return usage[0]?.equipment ?? null
}

type CatalogAccumulator = {
  exerciseId: string
  name: string
  nameFr: string | null
  muscleGroup: string | null
  equipment: string | null
  workoutIds: Set<string>
  lastDate: string
  lastLine: WorkoutLine
  byEquipment: Map<
    string,
    { workoutIds: Set<string>; lastDate: string; lastLine: WorkoutLine }
  >
}

function isMoreRecent(candidate: string, current: string): boolean {
  return parseWorkoutDate(candidate).getTime() > parseWorkoutDate(current).getTime()
}

function currentPerformanceOf({ lastLine }: { lastLine: WorkoutLine }): string | null {
  const best = highlightSet(lastLine.sets, liftsFullBodyweight(lastLine.exercise))
  return best ? formatLineSetSummary(best, lastLine) : null
}

/** Liste stats : 1 ligne par mouvement, perfs par équipement. */
export function buildExerciseCatalog(
  workouts: WorkoutSummary[],
): ExerciseCatalogEntry[] {
  const byExercise = new Map<string, CatalogAccumulator>()

  for (const workout of workouts) {
    for (const exercise of workout.workout_exercises) {
      if (!exercise.exercise) {
        continue
      }
      const id = exercise.exercise.id
      const equipment = workoutLineEquipment(exercise)
      let entry = byExercise.get(id)
      if (!entry) {
        entry = {
          exerciseId: id,
          name: exercise.exercise.name,
          nameFr: exercise.exercise.name_fr ?? null,
          muscleGroup: exercise.exercise.muscle_group,
          equipment: exercise.exercise.equipment,
          workoutIds: new Set(),
          lastDate: workout.started_at,
          lastLine: exercise,
          byEquipment: new Map(),
        }
        byExercise.set(id, entry)
      } else if (isMoreRecent(workout.started_at, entry.lastDate)) {
        entry.lastDate = workout.started_at
        entry.lastLine = exercise
      }
      entry.workoutIds.add(workout.id)

      const perEquipment = entry.byEquipment.get(equipment)
      if (!perEquipment) {
        entry.byEquipment.set(equipment, {
          workoutIds: new Set([workout.id]),
          lastDate: workout.started_at,
          lastLine: exercise,
        })
      } else {
        perEquipment.workoutIds.add(workout.id)
        if (isMoreRecent(workout.started_at, perEquipment.lastDate)) {
          perEquipment.lastDate = workout.started_at
          perEquipment.lastLine = exercise
        }
      }
    }
  }

  return [...byExercise.values()]
    .map((entry) => {
      const equipmentPerformances = [...entry.byEquipment.entries()]
        .map(([equipment, value]) => ({
          equipment,
          sessionCount: value.workoutIds.size,
          lastDate: value.lastDate,
          currentPerformance: currentPerformanceOf(value),
        }))
        .sort(
          (left, right) =>
            parseWorkoutDate(right.lastDate).getTime() -
            parseWorkoutDate(left.lastDate).getTime(),
        )

      return {
        exerciseId: entry.exerciseId,
        name: entry.name,
        nameFr: entry.nameFr,
        muscleGroup: entry.muscleGroup,
        equipment: entry.equipment,
        sessionCount: entry.workoutIds.size,
        lastDate: entry.lastDate,
        currentPerformance: currentPerformanceOf(entry),
        equipmentPerformances,
      } satisfies ExerciseCatalogEntry
    })
    .sort((left, right) => {
      if (right.sessionCount !== left.sessionCount) {
        return right.sessionCount - left.sessionCount
      }

      return left.name.localeCompare(right.name, 'fr')
    })
}

export function findExerciseInCatalog(
  catalog: ExerciseCatalogEntry[],
  exerciseId: string,
): ExerciseCatalogEntry | undefined {
  return catalog.find((entry) => entry.exerciseId === exerciseId)
}

/** Meilleure valeur d'un groupe de séances ; un total se compare séance par séance. */
function bestOfSessions(
  metric: ExerciseMetric,
  sessions: readonly ExerciseSession[],
  keep: (set: WorkoutSet) => boolean = () => true,
): MetricBest | null {
  let best: MetricBest | null = null
  for (const session of sessions) {
    const result = metricValue(metric, session.sets.filter(keep))
    if (result && (!best || result.value > best.value)) {
      best = {
        value: result.value,
        label:
          (result.set && formatLineSetSummary(result.set, session.line)) ??
          formatMetricValue(metric, result.value),
      }
    }
  }
  return best
}

/** Coupe la période en deux, entre son début et aujourd'hui (jamais la fin du mois ou de l'année). */
function splitPeriod(
  sessions: ExerciseSession[],
  range: PeriodRange,
  now: Date,
): [ExerciseSession[], ExerciseSession[]] {
  if (!range.start) {
    const middle = Math.max(1, Math.ceil(sessions.length / 2))
    return [sessions.slice(0, middle), sessions.slice(middle)]
  }
  const midpoint = (range.start.getTime() + now.getTime()) / 2
  return [
    sessions.filter((session) => Date.parse(session.date) <= midpoint),
    sessions.filter((session) => Date.parse(session.date) > midpoint),
  ]
}

function compare(baseline: MetricBest | null, current: MetricBest | null): MetricComparison {
  if (!baseline || !current) {
    return { baseline, current, delta: null, deltaPercent: null }
  }
  const delta = Math.round((current.value - baseline.value) * 100) / 100
  return { baseline, current, delta, deltaPercent: Math.round((delta / baseline.value) * 1000) / 10 }
}

/** Progression d'un exercice sur une période, dans la mesure demandée si elle a des données. */
export function buildExerciseProgression(
  sessions: ExerciseSession[],
  period: StatsPeriod,
  requestedMetric: ExerciseMetric | null = null,
  now = new Date(),
): ExerciseProgression {
  const range = resolvePeriodRange(period, now)
  const inPeriod = sessions.filter((session) => isDateInRange(parseWorkoutDate(session.date), range))
  const { metrics, defaultMetric } = resolveMetricTabs(
    inPeriod.map((session) => session.sets),
    sessions.some((session) => liftsFullBodyweight(session.line.exercise)),
  )
  const metric =
    requestedMetric && metrics.includes(requestedMetric) ? requestedMetric : defaultMetric
  if (!metric) {
    return {
      sessions: inPeriod,
      metrics,
      metric,
      timeline: [],
      best: null,
      comparison: compare(null, null),
      highRpeComparison: null,
    }
  }

  const timeline = inPeriod.flatMap((session): ExerciseTimelinePoint[] => {
    const result = metricValue(metric, session.sets)
    if (!result) return []
    const efforts = session.sets.flatMap((set) => set.rpe ?? [])
    return [
      {
        date: session.date,
        workoutId: session.workoutId,
        workoutTitle: session.workoutTitle,
        value: result.value,
        label:
          (result.set && formatLineSetSummary(result.set, session.line)) ??
          formatMetricValue(metric, result.value),
        isRough: metric === 'oneRm' && (result.set?.reps ?? 0) > RELIABLE_ONE_RM_MAX_REPS,
        maxRpe: efforts.length > 0 ? Math.max(...efforts) : null,
      },
    ]
  })
  const best = timeline.reduce<ExerciseTimelinePoint | null>(
    (current, point) => (!current || point.value > current.value ? point : current),
    null,
  )

  const [firstHalf, secondHalf] = splitPeriod(inPeriod, range, now)
  const effortMetric = metric === 'totalReps' ? 'maxReps' : metric
  const isHighRpe = (set: WorkoutSet) => (set.rpe ?? 0) >= HIGH_RPE_THRESHOLD

  return {
    sessions: inPeriod,
    metrics,
    metric,
    timeline,
    best,
    comparison: compare(bestOfSessions(metric, firstHalf), bestOfSessions(metric, secondHalf)),
    highRpeComparison:
      metric === 'duration' || metric === 'distance'
        ? null
        : compare(
            bestOfSessions(effortMetric, firstHalf, isHighRpe),
            bestOfSessions(effortMetric, secondHalf, isHighRpe),
          ),
  }
}
