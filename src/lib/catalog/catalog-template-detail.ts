import { formatCatalogEntryMeta, formatCatalogGoalTags } from '@/lib/catalog/session-template-labels'
import { summarizeTemplateMuscleGroups } from '@/lib/catalog/session-template-muscle-summary'
import type { ManifestCatalogSessionTemplate } from '@/lib/catalog/session-template-types'
import type { CatalogSessionTemplateDetail } from '@/lib/graphql/operations'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { formatEquipmentLabel } from '@/lib/workout/exercise-labels'
import { formatLineSetSummary } from '@/lib/stats/exercise-metric'
import { formatEmomTemplateMeta, isEmomSessionMode } from '@/lib/workout/template-session-label'

type DetailTemplateExercise =
  CatalogSessionTemplateDetail['source_workout_template']['workout_template_exercises'][number]

export type CatalogTemplateDetailExercise = {
  key: string
  exerciseId: string | null
  name: string
  nameFr: string | null
  /** « Circuit A » quand l'exercice est enchaîné avec d'autres. */
  groupLabel: string | null
  /** Renseigné seulement pour le repli manifeste (pas de séries connues). */
  muscleLabel: string | null
  equipmentLabel: string | null
  /** « 3 séries · 10x20kg », « Objectif : 12 reps » ou « Séries libres ». */
  setsSummary: string
  /** Repos propre à l'exercice, seulement s'il diffère du repos par défaut. */
  restLabel: string | null
  /** Consigne d'exécution ou d'intensité. */
  notes: string | null
}

export type CatalogTemplateDetailModel = {
  slug: string
  title: string
  description: string
  meta: string
  goalLabel: string
  sessionModeLabel: string
  defaultRestLabel: string | null
  exercises: CatalogTemplateDetailExercise[]
  /** `manifest` : catalogue pas encore en base, contenu indicatif sans séries. */
  source: 'remote' | 'manifest'
}

/** « 45 s », « 2 min », « 1 min 30 ». */
export function formatRestDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || seconds <= 0) {
    return null
  }

  if (seconds < 60) {
    return `${seconds} s`
  }

  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${String(rest).padStart(2, '0')}`
}

/** Classique (enchaînement série par série), Circuit (exercices groupés) ou EMOM. */
export function formatCatalogSessionMode(
  template: Pick<
    CatalogSessionTemplateDetail['source_workout_template'],
    'session_mode' | 'emom_total_minutes' | 'emom_interval_seconds' | 'workout_template_exercises'
  >,
): string {
  if (isEmomSessionMode(template.session_mode)) {
    const meta = formatEmomTemplateMeta(
      template.session_mode,
      template.emom_total_minutes,
      template.emom_interval_seconds,
    )
    return meta ? `EMOM · ${meta}` : 'EMOM'
  }

  const hasGroups = template.workout_template_exercises.some((line) => line.superset_id != null)
  return hasGroups ? 'Circuit' : 'Classique'
}

/** « 8–12 reps » pour une fourchette sans charge prescrite. */
function formatRepRange(set: DetailTemplateExercise['workout_template_sets'][number]): string | null {
  if (set.reps == null || set.reps_max == null || set.reps_max <= set.reps || set.weight_kg) {
    return null
  }
  return `${set.reps}–${set.reps_max} reps`
}

function formatSetsSummary(line: DetailTemplateExercise): string {
  const sets = (line.workout_template_sets ?? []).filter((set) => set.set_type !== 'warmup')
  const warmups = (line.workout_template_sets ?? []).length - sets.length

  if (sets.length > 0) {
    const summaries = sets.map(
      (set) =>
        formatRepRange(set) ?? formatLineSetSummary(set, line, { includeRpe: false }) ?? 'libre',
    )
    const distinct = [...new Set(summaries)]
    const count = `${sets.length} série${sets.length > 1 ? 's' : ''}`
    const warmupLabel = warmups > 0 ? ` (+${warmups} échauffement${warmups > 1 ? 's' : ''})` : ''
    return `${count}${warmupLabel} · ${distinct.join(', ')}`
  }

  const target = formatLineSetSummary(
    { reps: line.target_reps ?? null, weight_kg: line.target_weight_kg ?? null },
    line,
    { includeRpe: false },
  )
  return target ? `Objectif : ${target}` : 'Séries libres'
}

function supersetLetters(exercises: DetailTemplateExercise[]): Map<number, string> {
  const letters = new Map<number, string>()
  for (const line of exercises) {
    if (line.superset_id != null && !letters.has(line.superset_id)) {
      letters.set(line.superset_id, String.fromCharCode(65 + (letters.size % 26)))
    }
  }
  return letters
}

export function buildCatalogTemplateDetailModel(
  detail: CatalogSessionTemplateDetail,
): CatalogTemplateDetailModel {
  const template = detail.source_workout_template
  const exercises = [...(template.workout_template_exercises ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order,
  )
  const defaultRest = template.default_rest_seconds ?? null
  const letters = supersetLetters(exercises)

  return {
    slug: detail.slug,
    title: detail.title_fr,
    description: detail.description_fr ?? '',
    meta: formatCatalogEntryMeta({
      level: detail.level,
      durationMinutes: detail.duration_minutes,
      muscleSummary: summarizeTemplateMuscleGroups(exercises),
    }),
    goalLabel: formatCatalogGoalTags(detail.goal_tags ?? []),
    sessionModeLabel: formatCatalogSessionMode({ ...template, workout_template_exercises: exercises }),
    // En EMOM, le repos est ce qui reste de la minute.
    defaultRestLabel: isEmomSessionMode(template.session_mode) ? null : formatRestDuration(defaultRest),
    exercises: exercises.map((line) => {
      const letter = line.superset_id != null ? letters.get(line.superset_id) : undefined
      const ownRest = line.default_rest_seconds ?? null

      return {
        key: line.id,
        exerciseId: line.exercise?.id ?? line.exercise_id ?? null,
        name: line.exercise?.name ?? 'Exercice',
        nameFr: line.exercise?.name_fr ?? null,
        groupLabel: letter ? `Circuit ${letter}` : null,
        muscleLabel: null,
        equipmentLabel: formatEquipmentLabel(line.equipment ?? line.exercise?.equipment),
        setsSummary: formatSetsSummary(line),
        restLabel:
          ownRest != null && ownRest !== defaultRest ? formatRestDuration(ownRest) : null,
        notes: line.notes?.trim() || null,
      }
    }),
    source: 'remote',
  }
}

/** Repli quand le catalogue n'est pas en base : exercices du manifeste, sans séries. */
export function buildCatalogTemplateDetailFromManifest(
  entry: ManifestCatalogSessionTemplate,
): CatalogTemplateDetailModel {
  return {
    slug: entry.slug,
    title: entry.title_fr,
    description: entry.description_fr,
    meta: formatCatalogEntryMeta({
      level: entry.level,
      durationMinutes: entry.duration_minutes,
      muscleSummary: summarizeTemplateMuscleGroups(entry.exercises),
    }),
    goalLabel: formatCatalogGoalTags([...entry.goal_tags]),
    sessionModeLabel: 'Classique',
    defaultRestLabel: null,
    exercises: entry.exercises.map((line, index) => ({
      key: `${entry.slug}-${index}`,
      exerciseId: null,
      name: line.name_fr,
      nameFr: line.name_fr,
      groupLabel: null,
      muscleLabel: MUSCLE_GROUP_LABELS[normalizeMuscleGroup(line.muscle_group)],
      equipmentLabel: null,
      setsSummary: '',
      restLabel: null,
      notes: null,
    })),
    source: 'manifest',
  }
}
