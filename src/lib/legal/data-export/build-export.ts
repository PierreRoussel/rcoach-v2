import { format } from 'date-fns'
import { fr } from 'date-fns/locale'

import { toCsv, type CsvColumn } from '@/lib/legal/data-export/csv'
import type {
  ExportMealLogEntry,
  ExportSet,
  ExportWorkout,
  ExportWorkoutExercise,
  RawExportData,
} from '@/lib/legal/data-export/export-types'

export const EXPORT_FORMAT_VERSION = 1

export type ExportFile = {
  /** Nom du fichier dans l'archive. */
  path: string
  content: string
}

export const EXPORT_FILE_NAMES = {
  json: 'rcoach-donnees.json',
  workoutSets: 'seances-series.csv',
  mealLog: 'journal-alimentaire.csv',
  bodyMetrics: 'poids-et-mesures.csv',
  readme: 'LISEZMOI.txt',
} as const

/** Options des CSV destinés à un tableur français (Excel, LibreOffice). */
const SPREADSHEET_FR = { separator: ';', decimalComma: true, bom: true } as const

const MEAL_TYPE_LABELS: Record<string, string> = {
  breakfast: 'Petit-déjeuner',
  lunch: 'Déjeuner',
  snack: 'Collation',
  dinner: 'Dîner',
}

/** Format de date des exports Hevy, relu par notre import (`parseHevyCsv`). */
export function formatHevyDate(iso: string | null): string {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return format(date, 'd MMMM yyyy, HH:mm', { locale: fr })
}

/** Date et heure locales lisibles (`2026-12-18 09:05`). */
function formatLocalDateTime(iso: string | null): string {
  if (!iso) {
    return ''
  }
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : format(date, 'yyyy-MM-dd HH:mm')
}

type WorkoutSetRow = {
  workout: ExportWorkout
  exercise: ExportWorkoutExercise
  set: ExportSet
}

/** Une ligne par série, colonnes du format Hevy / Strong (réversibilité, SPEC-ATH-012). */
const WORKOUT_SET_COLUMNS: CsvColumn<WorkoutSetRow>[] = [
  { header: 'title', value: (row) => row.workout.title ?? 'Séance' },
  { header: 'start_time', value: (row) => formatHevyDate(row.workout.started_at) },
  { header: 'end_time', value: (row) => formatHevyDate(row.workout.ended_at) },
  { header: 'description', value: (row) => row.workout.notes },
  { header: 'exercise_title', value: (row) => row.exercise.exercise?.name ?? '' },
  { header: 'superset_id', value: (row) => row.exercise.superset_id },
  { header: 'exercise_notes', value: (row) => row.exercise.notes },
  { header: 'set_index', value: (row) => row.set.set_index },
  { header: 'set_type', value: (row) => row.set.set_type ?? 'normal' },
  { header: 'weight_kg', value: (row) => row.set.weight_kg },
  { header: 'reps', value: (row) => row.set.reps },
  { header: 'distance_km', value: (row) => row.set.distance_km },
  { header: 'duration_seconds', value: (row) => row.set.duration_seconds },
  { header: 'rpe', value: (row) => row.set.rpe },
]

export function flattenWorkoutSets(workouts: readonly ExportWorkout[]): WorkoutSetRow[] {
  return workouts.flatMap((workout) =>
    workout.workout_exercises.flatMap((exercise) =>
      exercise.sets.map((set) => ({ workout, exercise, set })),
    ),
  )
}

export function buildWorkoutSetsCsv(workouts: readonly ExportWorkout[]): string {
  return toCsv(flattenWorkoutSets(workouts), WORKOUT_SET_COLUMNS, { separator: ',' })
}

const MEAL_LOG_COLUMNS: CsvColumn<ExportMealLogEntry>[] = [
  { header: 'Date', value: (row) => row.logged_date },
  { header: 'Repas', value: (row) => MEAL_TYPE_LABELS[row.meal_type] ?? row.meal_type },
  { header: 'Aliment', value: (row) => row.food?.name ?? row.custom_name ?? '' },
  { header: 'Marque', value: (row) => row.food?.brand },
  { header: 'Quantité (g)', value: (row) => row.quantity_g },
  { header: 'Portions', value: (row) => row.servings },
  { header: 'Calories (kcal)', value: (row) => row.calories },
  { header: 'Glucides (g)', value: (row) => row.carbs_g },
  { header: 'Protéines (g)', value: (row) => row.protein_g },
  { header: 'Lipides (g)', value: (row) => row.fat_g },
]

export function buildMealLogCsv(entries: readonly ExportMealLogEntry[]): string {
  return toCsv(entries, MEAL_LOG_COLUMNS, SPREADSHEET_FR)
}

type BodyMetricRow = {
  logged_at: string
  label: string
  value: number
  unit: string
  source: string | null
}

const BODY_METRIC_COLUMNS: CsvColumn<BodyMetricRow>[] = [
  { header: 'Date', value: (row) => formatLocalDateTime(row.logged_at) },
  { header: 'Mesure', value: (row) => row.label },
  { header: 'Valeur', value: (row) => row.value },
  { header: 'Unité', value: (row) => row.unit },
  { header: 'Source', value: (row) => row.source },
]

export function buildBodyMetricsCsv(
  data: Pick<RawExportData, 'weight_entries' | 'waist_entries'>,
): string {
  const rows: BodyMetricRow[] = [
    ...data.weight_entries.map((entry) => ({
      logged_at: entry.logged_at,
      label: 'Poids',
      value: entry.weight_kg,
      unit: 'kg',
      source: entry.source,
    })),
    ...data.waist_entries.map((entry) => ({
      logged_at: entry.logged_at,
      label: 'Tour de taille',
      value: entry.waist_cm,
      unit: 'cm',
      source: entry.source,
    })),
  ].sort((left, right) => left.logged_at.localeCompare(right.logged_at))
  return toCsv(rows, BODY_METRIC_COLUMNS, SPREADSHEET_FR)
}

export function countExportSets(workouts: readonly ExportWorkout[]): number {
  return flattenWorkoutSets(workouts).length
}

/** Document JSON complet et structuré par domaine (art. 20 : format lisible par machine). */
export function buildExportJson(data: RawExportData, generatedAt: Date) {
  return {
    format: 'rcoach-export',
    version: EXPORT_FORMAT_VERSION,
    generated_at: generatedAt.toISOString(),
    account: data.account,
    profile: data.profile,
    consents: {
      health_data_consent_at_on_this_device: data.local_health_data_consent_at,
      note:
        "Les dates d'acceptation des CGU, de la politique de confidentialité et du consentement santé sont conservées par RCoach et communiquées sur simple demande au support.",
    },
    goals: {
      weight_goal: data.weight_goal,
      nutrition_settings: data.nutrition_settings,
    },
    body: {
      measurements: data.measurements,
      weight_entries: data.weight_entries,
      waist_entries: data.waist_entries,
    },
    heart_rate_settings: data.heart_rate_settings,
    on_this_device_only: data.local_private_data ?? null,
    group_classes: data.group_classes ?? null,
    activities: data.activities ?? [],
    workouts: data.workouts,
    workout_templates: data.workout_templates,
    scheduled_sessions: data.scheduled_sessions,
    nutrition: {
      meal_log: data.meal_log,
      custom_foods: data.custom_foods,
      food_favorites: data.food_favorites,
    },
    social: {
      friendships: data.friendships,
      feed_posts: data.feed_posts,
      badges: data.badges,
    },
    subscriptions: data.subscriptions,
    counts: {
      workouts: data.workouts.length,
      sets: countExportSets(data.workouts),
      meal_log_entries: data.meal_log.length,
      weight_entries: data.weight_entries.length,
      waist_entries: data.waist_entries.length,
      custom_foods: data.custom_foods.length,
      workout_templates: data.workout_templates.length,
      friendships: data.friendships.length,
      feed_posts: data.feed_posts.length,
    },
  }
}

function buildReadme(generatedAt: Date): string {
  return [
    'Export de vos données RCoach',
    `Généré le ${format(generatedAt, "d MMMM yyyy 'à' HH:mm", { locale: fr })}.`,
    '',
    `${EXPORT_FILE_NAMES.json} : toutes vos données, au format JSON (profil, objectifs, mesures, séances et séries, fréquence cardiaque, journal alimentaire, aliments créés, modèles, planning, amis, publications, badges, abonnement).`,
    `${EXPORT_FILE_NAMES.workoutSets} : une ligne par série, au format Hevy / Strong. Ce fichier peut être réimporté dans RCoach ou dans une autre application.`,
    `${EXPORT_FILE_NAMES.mealLog} : votre journal alimentaire, lisible dans un tableur.`,
    `${EXPORT_FILE_NAMES.bodyMetrics} : vos pesées et tours de taille, lisibles dans un tableur.`,
    '',
    'La forme du jour et le suivi du cycle ne vivent que sur votre téléphone : cet export contient ceux de cet appareil seulement.',
    'Ces fichiers contiennent des données de santé. Conservez-les dans un endroit sûr.',
    'Une question ? Écrivez au support depuis Profil > Configuration du compte.',
    '',
  ].join('\r\n')
}

/** Fichiers de l'archive, dans l'ordre d'affichage. */
export function buildExportFiles(data: RawExportData, generatedAt: Date): ExportFile[] {
  return [
    { path: EXPORT_FILE_NAMES.readme, content: buildReadme(generatedAt) },
    {
      path: EXPORT_FILE_NAMES.json,
      content: `${JSON.stringify(buildExportJson(data, generatedAt), null, 2)}\n`,
    },
    { path: EXPORT_FILE_NAMES.workoutSets, content: buildWorkoutSetsCsv(data.workouts) },
    { path: EXPORT_FILE_NAMES.mealLog, content: buildMealLogCsv(data.meal_log) },
    { path: EXPORT_FILE_NAMES.bodyMetrics, content: buildBodyMetricsCsv(data) },
  ]
}

/** `rcoach-export-2026-12-18.zip` */
export function exportArchiveFilename(generatedAt: Date): string {
  return `rcoach-export-${format(generatedAt, 'yyyy-MM-dd')}.zip`
}
