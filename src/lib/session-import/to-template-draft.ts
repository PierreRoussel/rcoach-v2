/**
 * ImportedSession + choix de revue → brouillon TemplateEditorForm + alertes.
 */
import type { Exercise } from '@/lib/graphql/operations'
import { defaultLineEquipment } from '@/lib/workout/exercise-instance-key'
import type {
  TemplateExerciseDraft,
  TemplateSetDraft,
} from '@/hooks/useWorkoutTemplates'
import {
  inferTrackingMode,
  resolveImportedExercise,
  type ExerciseResolution,
  type ImportAlias,
} from '@/lib/session-import/resolve-exercises'
import type { ImportedExercise, ImportedSession, ImportedSet } from '@/lib/session-import/schema'
import type { SessionMode } from '@/lib/workout/session-mode'
import { countLabel } from '@/lib/i18n/plural'

export const IMPORT_DEFAULT_REST_SECONDS = 90

export type ReviewDecision =
  | { kind: 'catalog'; exerciseId: string; equipment: string | null }
  | { kind: 'ignore' }

export type ReviewItem = {
  key: string
  blockIndex: number
  imported: ImportedExercise
  resolution: ExerciseResolution
  /** Null = rien choisi : bloquant si la résolution n'est pas « sûre ». */
  decision: ReviewDecision | null
}

export type ReviewAlert = {
  key: string
  itemKey: string | null
  level: 'blocking' | 'warning'
  message: string
}

/** Décision par défaut : le plus proche, à vérifier si la résolution n'est pas sûre. */
export function preselect(resolution: ExerciseResolution): ReviewDecision | null {
  const exercise = resolution.exercise ?? resolution.candidates[0]?.exercise ?? null
  if (!exercise) return null
  return {
    kind: 'catalog',
    exerciseId: exercise.id,
    equipment: resolution.equipment ?? defaultLineEquipment(exercise),
  }
}

export function buildReviewItems(
  session: ImportedSession,
  catalog: Exercise[],
  aliases: ImportAlias[] = [],
): ReviewItem[] {
  const items: ReviewItem[] = []
  session.blocks.forEach((block, blockIndex) => {
    block.exercises.forEach((imported, exerciseIndex) => {
      const resolution = resolveImportedExercise(imported, catalog, aliases)
      items.push({
        key: `${blockIndex}-${exerciseIndex}`,
        blockIndex,
        imported,
        resolution,
        // Toujours présélectionner le plus proche : l'utilisateur corrige si besoin.
        decision: preselect(resolution),
      })
    })
  })
  return items
}

function setHasTarget(set: ImportedSet) {
  return set.reps != null || set.is_amrap || set.duration_seconds != null || set.distance_m != null
}

export function collectReviewAlerts(session: ImportedSession, items: ReviewItem[]): ReviewAlert[] {
  const alerts: ReviewAlert[] = []
  for (const item of items) {
    const name = item.imported.raw_name
    const preselected =
      item.decision?.kind === 'catalog' &&
      item.resolution.status !== 'sure' &&
      item.decision.exerciseId === (item.resolution.exercise ?? item.resolution.candidates[0]?.exercise)?.id
    if (preselected) {
      alerts.push({
        key: `${item.key}-preselected`,
        itemKey: item.key,
        level: 'warning',
        message: `« ${name} » : exercice le plus proche présélectionné, vérifiez-le.`,
      })
    }
    if (!item.decision) {
      alerts.push({
        key: `${item.key}-resolve`,
        itemKey: item.key,
        level: 'blocking',
        message: `« ${name} » : exercice inconnu, choisissez-le ou ignorez la ligne.`,
      })
    }
    if (item.decision?.kind === 'ignore') continue

    if (item.imported.sets.length === 0 || item.imported.sets.some((set) => !setHasTarget(set))) {
      alerts.push({
        key: `${item.key}-target`,
        itemKey: item.key,
        level: 'blocking',
        message: `« ${name} » : une série n'a ni reps, ni durée, ni distance.`,
      })
    }
    if (item.imported.sets.some((set) => set.copied)) {
      alerts.push({
        key: `${item.key}-copied`,
        itemKey: item.key,
        level: 'warning',
        message: `« ${name} » : charge recopiée sur les dernières séries.`,
      })
    }
    if (item.imported.confidence.values === 'low') {
      alerts.push({
        key: `${item.key}-low`,
        itemKey: item.key,
        level: 'warning',
        message: `« ${name} » : valeurs peu lisibles, vérifiez-les.`,
      })
    }
    if (item.imported.sets.some((set) => set.weight_unit_source === 'lb')) {
      alerts.push({
        key: `${item.key}-lb`,
        itemKey: item.key,
        level: 'warning',
        message: `« ${name} » : charges converties de lb en kg.`,
      })
    }
  }

  if (session.unparsed_lines.length > 0) {
    alerts.push({
      key: 'unparsed',
      itemKey: null,
      level: 'warning',
      message: `${countLabel(session.unparsed_lines.length, 'ligne non comprise', 'lignes non comprises')}, voir en bas.`,
    })
  }
  return alerts
}

export function hasBlockingAlerts(alerts: ReviewAlert[]) {
  return alerts.some((alert) => alert.level === 'blocking')
}

export function importedSetToTemplateSet(
  set: ImportedSet,
  setIndex: number,
  exerciseRest: number,
): TemplateSetDraft {
  const restSeconds = set.rest_seconds ?? exerciseRest
  return {
    setIndex,
    setType: set.set_type,
    weightKg: set.weight_kg,
    reps: set.reps,
    durationSeconds: set.duration_seconds,
    restSeconds,
    usesGlobalRest: set.rest_seconds == null || set.rest_seconds === exerciseRest,
    targetRpe: set.target_rpe,
    repsMax: set.reps_max,
    tempo: set.tempo,
    targetPercent1rm: set.target_percent_1rm,
    isAmrap: set.is_amrap,
    distanceM: set.distance_m,
  }
}

export type ImportedTemplateDraft = {
  name: string
  folderName: string | null
  sessionMode: SessionMode
  emomIntervalSeconds: number
  emomTotalMinutes: number
  exercises: TemplateExerciseDraft[]
}

export function buildImportedTemplateDraft(
  session: ImportedSession,
  items: ReviewItem[],
  catalog: Exercise[],
  fallbackName = 'Séance importée',
): ImportedTemplateDraft {
  const byId = new Map(catalog.map((exercise) => [exercise.id, exercise]))
  const globalRest = session.global_rest_seconds ?? IMPORT_DEFAULT_REST_SECONDS
  const supersetIds = new Map<number, number>()
  const exercises: TemplateExerciseDraft[] = []

  for (const item of items) {
    const decision = item.decision
    if (!decision || decision.kind !== 'catalog') continue
    const exercise = byId.get(decision.exerciseId)
    if (!exercise) continue

    const block = session.blocks[item.blockIndex]
    const activeInBlock = items.filter(
      (other) => other.blockIndex === item.blockIndex && other.decision?.kind === 'catalog',
    ).length
    let supersetId: number | null = null
    if (block?.kind === 'superset' && activeInBlock > 1) {
      if (!supersetIds.has(item.blockIndex)) supersetIds.set(item.blockIndex, supersetIds.size + 1)
      supersetId = supersetIds.get(item.blockIndex)!
    }

    const exerciseRest = item.imported.rest_seconds ?? globalRest
    exercises.push({
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      exerciseNameFr: exercise.name_fr ?? null,
      muscleGroup: exercise.muscle_group,
      secondaryMuscleGroups: exercise.secondary_muscle_groups ?? [],
      equipment: decision.equipment ?? exercise.equipment,
      trackingMode: inferTrackingMode(item.imported.sets, exercise.tracking_mode),
      supersetId,
      emomGroupId: null,
      targetReps: null,
      targetWeightKg: null,
      notes: item.imported.notes,
      defaultRestSeconds: exerciseRest,
      sets: item.imported.sets.map((set, index) => importedSetToTemplateSet(set, index, exerciseRest)),
    })
  }

  const isEmom = session.session_mode === 'emom'
  return {
    name: (session.title ?? '').trim() || fallbackName,
    folderName: session.program_title?.trim() || null,
    sessionMode: isEmom ? 'emom' : 'circuit',
    emomIntervalSeconds: session.emom_interval_seconds ?? 60,
    emomTotalMinutes: session.emom_total_minutes ?? 12,
    exercises,
  }
}

export function summarizeImport(items: ReviewItem[]) {
  const kept = items.filter((item) => item.decision?.kind !== 'ignore')
  return {
    exerciseCount: kept.length,
    setCount: kept.reduce((total, item) => total + item.imported.sets.length, 0),
  }
}

type AliasSource = {
  imported: { raw_name: string }
  resolution: Pick<ExerciseResolution, 'status' | 'via' | 'exercise'>
  decision: ReviewDecision | null
}

/**
 * Apprentissage : seules les corrections (choix différent de l'automatique, ou
 * résolution qui n'était pas sûre) deviennent des alias pour les imports suivants.
 */
export function collectAliasCorrections(items: AliasSource[]) {
  return items.flatMap((item) => {
    const decision = item.decision
    if (decision?.kind !== 'catalog' || item.resolution.via === 'alias') return []
    const changed =
      item.resolution.status !== 'sure' || item.resolution.exercise?.id !== decision.exerciseId
    return changed
      ? [{ rawName: item.imported.raw_name, exerciseId: decision.exerciseId, equipment: decision.equipment }]
      : []
  })
}
