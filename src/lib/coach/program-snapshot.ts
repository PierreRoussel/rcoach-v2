import type { WorkoutTemplate } from '@/lib/graphql/operations'
import type {
  TemplateDraft,
  TemplateExerciseDraft,
  TemplateSetType,
} from '@/hooks/useWorkoutTemplates'
import { toPlannedSet, type PlannedLine } from '@/lib/schedule/planned-loads'
import { normalizeSessionMode } from '@/lib/workout/session-mode'
import {
  getCurrentExerciseMergeMap,
  remapExerciseIdsDeep,
} from '@/lib/workout/exercise-merge-map'

function normalizeSetType(value: string | null | undefined): TemplateSetType {
  if (value === 'warmup' || value === 'failure') {
    return value
  }
  return 'normal'
}

export type ProgramTemplateSnapshot = {
  version: 1
  templateId: string
  name: string
  defaultRestSeconds: number
  sessionMode: string
  emomIntervalSeconds: number | null
  emomTotalMinutes: number | null
  capturedAt: string
  /** Charges fixées pour cette date : au démarrage, elles priment sur les dernières charges réelles. */
  adjusted?: boolean
  exercises: Array<{
    exerciseId: string
    exerciseName: string
    muscleGroup: string | null
    /** Optionnel : absent des snapshots antérieurs aux muscles secondaires. */
    secondaryMuscleGroups?: string[] | null
    equipment: string | null
    /** Optionnel : snapshots écrits avant / après migration. */
    trackingMode?: string | null
    sets: Array<{
      setType: string
      weightKg: number | null
      reps: number | null
      restSeconds: number
      durationSeconds: number | null
      targetRpe: number | null
    }>
  }>
}

export function buildProgramTemplateSnapshot(
  template: WorkoutTemplate,
): ProgramTemplateSnapshot {
  const defaultRestSeconds = template.default_rest_seconds ?? 90

  return {
    version: 1,
    templateId: template.id,
    name: template.name,
    defaultRestSeconds,
    sessionMode: normalizeSessionMode(template.session_mode),
    emomIntervalSeconds: template.emom_interval_seconds ?? null,
    emomTotalMinutes: template.emom_total_minutes ?? null,
    capturedAt: new Date().toISOString(),
    exercises: template.workout_template_exercises.flatMap((line) => {
      const exerciseId = line.exercise?.id ?? line.exercise_id ?? null
      if (!exerciseId) {
        return []
      }

      const exerciseDefaultRest = line.default_rest_seconds ?? defaultRestSeconds

      return [
        {
          exerciseId,
          exerciseName: line.exercise?.name ?? 'Exercice',
          muscleGroup: line.exercise?.muscle_group ?? null,
          secondaryMuscleGroups: line.exercise?.secondary_muscle_groups ?? [],
          equipment: line.equipment ?? line.exercise?.equipment ?? null,
          trackingMode: line.tracking_mode ?? null,
          sets: (line.workout_template_sets ?? []).map((set) => ({
            setType: normalizeSetType(set.set_type),
            weightKg: set.weight_kg,
            reps: set.reps,
            restSeconds: set.rest_seconds ?? exerciseDefaultRest,
            durationSeconds: set.duration_seconds ?? null,
            targetRpe: set.target_rpe ?? null,
          })),
        },
      ]
    }),
  }
}

export function parseProgramTemplateSnapshot(
  value: unknown,
): ProgramTemplateSnapshot | null {
  if (!value || typeof value !== 'object') {
    return null
  }

  const record = value as Partial<ProgramTemplateSnapshot>
  if (record.version !== 1 || !record.templateId || !record.name) {
    return null
  }

  if (!Array.isArray(record.exercises)) {
    return null
  }

  const snapshot = record as ProgramTemplateSnapshot
  // Ids fusionnés depuis la capture : racine + équipement / suivi figés.
  const remapped = remapExerciseIdsDeep(snapshot, getCurrentExerciseMergeMap()) as ProgramTemplateSnapshot
  return {
    ...remapped,
    exercises: remapped.exercises.map((line) => ({
      ...line,
      trackingMode: typeof line.trackingMode === 'string' ? line.trackingMode : null,
    })),
  }
}

export function snapshotToPlannedLines(snapshot: ProgramTemplateSnapshot): PlannedLine[] {
  return snapshot.exercises.map((line) => ({
    exerciseId: line.exerciseId,
    exerciseName: line.exerciseName,
    equipment: line.equipment,
    sets: line.sets.map(toPlannedSet),
  }))
}

/** Copie de la séance avec de nouvelles séries, pour cette date seulement (lignes dans le même ordre). */
export function adjustProgramSnapshot(
  snapshot: ProgramTemplateSnapshot,
  lines: PlannedLine[],
): ProgramTemplateSnapshot {
  return {
    ...snapshot,
    adjusted: true,
    exercises: snapshot.exercises.map((line, index) => ({
      ...line,
      sets: lines[index]?.sets ?? line.sets,
    })),
  }
}

export function snapshotToTemplateDraft(
  snapshot: ProgramTemplateSnapshot,
): TemplateDraft {
  const exercises: TemplateExerciseDraft[] = snapshot.exercises.map((line) => ({
    exerciseId: line.exerciseId,
    exerciseName: line.exerciseName,
    muscleGroup: line.muscleGroup,
    secondaryMuscleGroups: line.secondaryMuscleGroups ?? [],
    equipment: line.equipment,
    trackingMode: line.trackingMode ?? null,
    supersetId: null,
    defaultRestSeconds: snapshot.defaultRestSeconds,
    sets: line.sets.map((set, setIndex) => ({
      setIndex,
      setType:
        set.setType === 'warmup' || set.setType === 'failure'
          ? set.setType
          : 'normal',
      weightKg: set.weightKg,
      reps: set.reps,
      durationSeconds: set.durationSeconds,
      restSeconds: set.restSeconds,
      usesGlobalRest: set.restSeconds === snapshot.defaultRestSeconds,
      targetRpe: set.targetRpe,
    })),
  }))

  return {
    sessionMode: normalizeSessionMode(snapshot.sessionMode),
    emomIntervalSeconds: snapshot.emomIntervalSeconds ?? 60,
    emomTotalMinutes: snapshot.emomTotalMinutes ?? 12,
    exercises,
  }
}