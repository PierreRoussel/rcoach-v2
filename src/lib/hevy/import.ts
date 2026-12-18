/**
 * Import d'historique CSV (Hevy, Strong, export RCoach `seances-series.csv`).
 * Le rapprochement des exercices avec le catalogue se fait à la revue
 * (`resolveImportedExercise`) : ce module ne fait que lire et assembler.
 */
import { parse } from 'date-fns'
import { enUS, fr } from 'date-fns/locale'
import Papa from 'papaparse'

export type HevyRow = {
  title: string
  start_time: string
  end_time: string
  description: string
  exercise_title: string
  superset_id: string
  exercise_notes: string
  set_index: string
  set_type: string
  weight_kg: string
  reps: string
  distance_km: string
  duration_seconds: string
  rpe: string
}

export type ParsedHevyWorkout = {
  title: string
  startedAt: string
  endedAt: string | null
  exercises: Array<{
    exerciseName: string
    sortOrder: number
    supersetId: number | null
    notes: string | null
    sets: Array<{
      setIndex: number
      setType: 'normal' | 'warmup' | 'failure'
      weightKg: number | null
      reps: number | null
      distanceKm: number | null
      durationSeconds: number | null
      rpe: number | null
    }>
  }>
}

export type HistoryCsvFormat = 'hevy' | 'strong'

export type ParsedHistoryCsv = {
  format: HistoryCsvFormat
  workouts: ParsedHevyWorkout[]
  /** Séances dont la date n'a pas pu être lue (signalées, jamais ignorées en silence). */
  invalidDateCount: number
}

const LB_TO_KG = 0.45359237
const MILE_TO_KM = 1.609344

/** Formats vus dans les exports : Hevy FR / EN, Strong, export RCoach. */
const DATE_FORMATS: Array<[string, typeof fr | undefined]> = [
  ['d MMMM yyyy, HH:mm', fr],
  ['d MMM yyyy, HH:mm', fr],
  ['d MMM yyyy, HH:mm', enUS],
  ['d MMMM yyyy, HH:mm', enUS],
  ['MMM d, yyyy, h:mm a', enUS],
  ['yyyy-MM-dd HH:mm:ss', undefined],
  ['yyyy-MM-dd HH:mm', undefined],
]

export function parseHistoryDate(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  for (const [pattern, locale] of DATE_FORMATS) {
    const parsed = parse(trimmed, pattern, new Date(), locale ? { locale } : undefined)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString()
    }
  }

  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const iso = new Date(trimmed)
    return Number.isNaN(iso.getTime()) ? null : iso.toISOString()
  }

  return null
}

function parseNumber(value: string | undefined): number | null {
  if (!value?.trim()) {
    return null
  }

  const parsed = Number(value.replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

function scaled(value: number | null, factor: number): number | null {
  return value == null ? null : Math.round(value * factor * 100) / 100
}

function normalizeSetType(value: string): 'normal' | 'warmup' | 'failure' {
  const lower = value.trim().toLowerCase()
  if (lower === 'warmup' || lower === 'w') {
    return 'warmup'
  }
  if (lower === 'failure' || lower === 'f') {
    return 'failure'
  }
  return 'normal'
}

type RawRow = Record<string, string | undefined>

/** Ligne Hevy (kg ou lb) → forme commune. */
function fromHevyRow(row: RawRow): HevyRow {
  const weightKg =
    row.weight_kg != null
      ? row.weight_kg
      : String(scaled(parseNumber(row.weight_lbs), LB_TO_KG) ?? '')
  const distanceKm =
    row.distance_km != null
      ? row.distance_km
      : String(scaled(parseNumber(row.distance_miles), MILE_TO_KM) ?? '')
  return {
    title: row.title ?? '',
    start_time: row.start_time ?? '',
    end_time: row.end_time ?? '',
    description: row.description ?? '',
    exercise_title: row.exercise_title ?? '',
    superset_id: row.superset_id ?? '',
    exercise_notes: row.exercise_notes ?? '',
    set_index: row.set_index ?? '',
    set_type: row.set_type ?? '',
    weight_kg: weightKg,
    reps: row.reps ?? '',
    distance_km: distanceKm,
    duration_seconds: row.duration_seconds ?? '',
    rpe: row.rpe ?? '',
  }
}

/** Ligne Strong (« Exercise Name », « Set Order »…) → forme commune. Charges supposées en kg. */
function fromStrongRow(row: RawRow): HevyRow {
  const setOrder = (row['Set Order'] ?? '').trim()
  return {
    title: row['Workout Name'] ?? '',
    start_time: row.Date ?? '',
    end_time: '',
    description: row['Workout Notes'] ?? '',
    exercise_title: row['Exercise Name'] ?? '',
    superset_id: '',
    exercise_notes: row.Notes ?? '',
    set_index: /^\d+$/.test(setOrder) ? String(Number(setOrder) - 1) : '',
    set_type: /^\d+$/.test(setOrder) ? 'normal' : setOrder,
    weight_kg: row.Weight ?? '',
    reps: row.Reps ?? '',
    distance_km: row.Distance ?? '',
    duration_seconds: row.Seconds ?? '',
    rpe: row.RPE ?? '',
  }
}

export function detectHistoryCsvFormat(headers: string[]): HistoryCsvFormat | null {
  if (headers.includes('exercise_title')) {
    return 'hevy'
  }
  if (headers.includes('Exercise Name')) {
    return 'strong'
  }
  return null
}

export function parseHistoryCsv(content: string): ParsedHistoryCsv {
  const parsed = Papa.parse<RawRow>(content, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.replace(/^\uFEFF/, '').trim(),
  })

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(parsed.errors[0]?.message ?? 'CSV invalide')
  }

  const format = detectHistoryCsvFormat(parsed.meta.fields ?? [])
  if (!format) {
    throw new Error('Fichier non reconnu : un export CSV Hevy ou Strong est attendu.')
  }

  const rows = parsed.data.map(format === 'hevy' ? fromHevyRow : fromStrongRow)
  const grouped = new Map<string, HevyRow[]>()

  for (const row of rows) {
    const key = `${row.title}::${row.start_time}`
    const bucket = grouped.get(key) ?? []
    bucket.push(row)
    grouped.set(key, bucket)
  }

  const workouts: ParsedHevyWorkout[] = []
  let invalidDateCount = 0

  for (const groupRows of grouped.values()) {
    const first = groupRows[0]
    if (!first) {
      continue
    }

    const startedAt = parseHistoryDate(first.start_time)
    if (!startedAt) {
      invalidDateCount += 1
      continue
    }

    const endedAt = parseHistoryDate(first.end_time)
    const exerciseOrder: string[] = []
    const exerciseMap = new Map<
      string,
      ParsedHevyWorkout['exercises'][number]
    >()

    for (const row of groupRows) {
      const exerciseName = row.exercise_title.trim()
      if (!exerciseName) {
        continue
      }

      if (!exerciseMap.has(exerciseName)) {
        exerciseOrder.push(exerciseName)
        exerciseMap.set(exerciseName, {
          exerciseName,
          sortOrder: exerciseOrder.length - 1,
          supersetId: parseNumber(row.superset_id),
          notes: row.exercise_notes.trim() || null,
          sets: [],
        })
      }

      const exercise = exerciseMap.get(exerciseName)
      if (!exercise) {
        continue
      }

      exercise.sets.push({
        setIndex: parseNumber(row.set_index) ?? exercise.sets.length,
        setType: normalizeSetType(row.set_type),
        weightKg: parseNumber(row.weight_kg),
        reps: parseNumber(row.reps),
        distanceKm: parseNumber(row.distance_km),
        durationSeconds: parseNumber(row.duration_seconds),
        rpe: parseNumber(row.rpe),
      })
    }

    workouts.push({
      title: first.title.trim() || (format === 'strong' ? 'Import Strong' : 'Import Hevy'),
      startedAt,
      endedAt,
      exercises: exerciseOrder
        .map((name) => exerciseMap.get(name))
        .filter((exercise): exercise is ParsedHevyWorkout['exercises'][number] =>
          Boolean(exercise),
        ),
    })
  }

  workouts.sort(
    (left, right) =>
      new Date(right.startedAt).getTime() - new Date(left.startedAt).getTime(),
  )
  return { format, workouts, invalidDateCount }
}

export function parseHevyCsv(content: string): ParsedHevyWorkout[] {
  return parseHistoryCsv(content).workouts
}

export type HistoryExerciseSummary = {
  name: string
  workoutCount: number
  setCount: number
}

/** Exercices distincts du fichier, les plus fréquents d'abord : c'est la liste à revoir. */
export function collectHistoryExercises(workouts: ParsedHevyWorkout[]): HistoryExerciseSummary[] {
  const byName = new Map<string, HistoryExerciseSummary>()
  for (const workout of workouts) {
    for (const exercise of workout.exercises) {
      const entry = byName.get(exercise.exerciseName) ?? {
        name: exercise.exerciseName,
        workoutCount: 0,
        setCount: 0,
      }
      entry.workoutCount += 1
      entry.setCount += exercise.sets.length
      byName.set(exercise.exerciseName, entry)
    }
  }
  return [...byName.values()].sort(
    (left, right) => right.setCount - left.setCount || left.name.localeCompare(right.name, 'fr'),
  )
}

export type HistoryExerciseChoice = { exerciseId: string; equipment: string | null } | null

/**
 * Séance à insérer, avec les exercices choisis à la revue. Un exercice sans
 * choix (ignoré) est rendu dans `skippedExercises`, jamais perdu en silence.
 */
export function buildHistoryWorkoutInsert(
  workout: ParsedHevyWorkout,
  choose: (exerciseName: string) => HistoryExerciseChoice,
) {
  const skippedExercises: string[] = []
  const workoutExercises = workout.exercises.flatMap((exercise) => {
    const choice = choose(exercise.exerciseName)
    if (!choice) {
      skippedExercises.push(exercise.exerciseName)
      return []
    }
    return [
      {
        exercise_id: choice.exerciseId,
        equipment: choice.equipment,
        superset_id: exercise.supersetId,
        notes: exercise.notes,
        sets: {
          data: exercise.sets.map((set) => ({
            set_index: set.setIndex,
            set_type: set.setType,
            weight_kg: set.weightKg,
            reps: set.reps,
            distance_km: set.distanceKm,
            duration_seconds: set.durationSeconds,
            rpe: set.rpe,
          })),
        },
      },
    ]
  })

  return {
    object:
      workoutExercises.length === 0
        ? null
        : {
            title: workout.title,
            started_at: workout.startedAt,
            ended_at: workout.endedAt,
            workout_exercises: {
              data: workoutExercises.map((exercise, sortOrder) => ({ sort_order: sortOrder, ...exercise })),
            },
          },
    skippedExercises,
  }
}
