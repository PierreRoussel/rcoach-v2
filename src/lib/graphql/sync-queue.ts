import { INSERT_WORKOUT } from '@/lib/graphql/operations'
import { flushNutritionSyncQueue } from '@/lib/graphql/nutrition-sync-queue'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { db } from '@/lib/db/dexie'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'
import {
  getCurrentExerciseMergeMap,
  remapExerciseIdsDeep,
} from '@/lib/workout/exercise-merge-map'
import type { NhostClient } from '@nhost/nhost-js'

export async function enqueueWorkoutInsert(payload: object) {
  await db.syncQueue.add({
    type: 'insert_workout',
    payload: JSON.stringify(payload),
    createdAt: new Date().toISOString(),
    attempts: 0,
  })
}

type WorkoutInsertObject = {
  workout_exercises?: { data?: Array<{ sets?: { data?: Array<Record<string, unknown>> } }> }
}

/** Retire `completed_at` des séries (schéma Hasura pas encore migré). */
export function stripSetCompletedAt<T extends object>(object: T): T {
  const typed = object as WorkoutInsertObject
  if (!typed.workout_exercises?.data) {
    return object
  }

  return {
    ...object,
    workout_exercises: {
      ...typed.workout_exercises,
      data: typed.workout_exercises.data.map((exercise) => ({
        ...exercise,
        sets: exercise.sets?.data
          ? {
              ...exercise.sets,
              data: exercise.sets.data.map((set) => {
                const rest = { ...set }
                delete rest.completed_at
                return rest
              }),
            }
          : exercise.sets,
      })),
    },
  } as T
}

const DEVIATION_FIELDS = ['prescribed_exercise_id', 'deviation_reason', 'skipped'] as const

/** Retire les colonnes d'écart coach (schéma Hasura pas encore migré) et les lignes sautées. */
export function stripDeviationFields<T extends object>(object: T): T {
  const typed = object as { workout_exercises?: { data?: Array<Record<string, unknown>> } }
  if (!typed.workout_exercises?.data) {
    return object
  }
  return {
    ...object,
    workout_exercises: {
      ...typed.workout_exercises,
      data: typed.workout_exercises.data
        .filter((line) => !line.skipped)
        .map((line) => {
          const rest = { ...line }
          for (const field of DEVIATION_FIELDS) delete rest[field]
          return rest
        }),
    },
  } as T
}

async function insertWorkoutObject(nhost: NhostClient, object: object): Promise<{
  insert_workouts_one: { id: string }
}> {
  try {
    return await insertWorkoutObjectCompat(nhost, object)
  } catch (error) {
    if (!DEVIATION_FIELDS.some((field) => isGraphqlMissingFieldError(error, field))) {
      throw error
    }
    return insertWorkoutObjectCompat(nhost, stripDeviationFields(object))
  }
}

async function insertWorkoutObjectCompat(nhost: NhostClient, object: object) {
  try {
    return await graphqlRequestWithLineEquipmentFallback<{
      insert_workouts_one: { id: string }
    }>(nhost, INSERT_WORKOUT, { object })
  } catch (error) {
    if (!isGraphqlMissingFieldError(error, 'completed_at')) {
      throw error
    }

    return graphqlRequestWithLineEquipmentFallback<{
      insert_workouts_one: { id: string }
    }>(nhost, INSERT_WORKOUT, { object: stripSetCompletedAt(object) })
  }
}

export async function flushSyncQueue(nhost: NhostClient) {
  const pending = await db.syncQueue.orderBy('createdAt').toArray()

  for (const item of pending) {
    if (item.type !== 'insert_workout') {
      continue
    }

    try {
      // Ids d'exercices fusionnés entre-temps : racine + équipement figé avant envoi.
      const object = remapExerciseIdsDeep(
        JSON.parse(item.payload),
        getCurrentExerciseMergeMap(),
      ) as object
      await insertWorkoutObject(nhost, object)
      if (item.id != null) {
        await db.syncQueue.delete(item.id)
      }
    } catch {
      if (item.id != null) {
        await db.syncQueue.update(item.id, { attempts: item.attempts + 1 })
      }
    }
  }

  await flushNutritionSyncQueue(nhost)
}

export async function syncWorkoutDraft(
  nhost: NhostClient,
  draft: {
    title: string
    startedAt: string
    sessionMode?: string
    workoutTemplateId?: string | null
    coachProgramId?: string | null
    programSessionId?: string | null
    exercises: Array<{
      exerciseId: string
      equipment?: string | null
      trackingMode?: string | null
      prescribedExerciseId?: string | null
      deviationReason?: string | null
      skipped?: boolean
      sets: Array<{
        setIndex: number
        setType: string
        weightKg: number | null
        reps: number | null
        rpe?: number | null
        durationSeconds?: number | null
        completedAt?: string | null
      }>
    }>
  },
): Promise<string> {
  const endedAt = new Date().toISOString()
  const object = {
    title: draft.title,
    started_at: draft.startedAt,
    ended_at: endedAt,
    session_mode: draft.sessionMode ?? 'circuit',
    workout_template_id: draft.workoutTemplateId ?? null,
    coach_program_id: draft.coachProgramId ?? null,
    program_session_id: draft.programSessionId ?? null,
    workout_exercises: {
      data: draft.exercises.map((exercise, sortOrder) => ({
        sort_order: sortOrder,
        exercise_id: exercise.exerciseId,
        equipment: normalizeInstanceEquipment(exercise.equipment),
        ...(exercise.trackingMode
          ? { tracking_mode: exercise.trackingMode }
          : {}),
        // Écarts séance coach : envoyés seulement s'ils existent (compat schéma non migré).
        ...(exercise.prescribedExerciseId
          ? { prescribed_exercise_id: exercise.prescribedExerciseId }
          : {}),
        ...(exercise.deviationReason ? { deviation_reason: exercise.deviationReason } : {}),
        ...(exercise.skipped ? { skipped: true } : {}),
        sets: {
          data: exercise.sets.map((set) => ({
            set_index: set.setIndex,
            set_type: set.setType,
            weight_kg: set.weightKg,
            reps: set.reps,
            rpe: set.rpe ?? null,
            duration_seconds: set.durationSeconds ?? null,
            completed_at: set.completedAt ?? null,
          })),
        },
      })),
    },
  }

  try {
    const data = await insertWorkoutObject(nhost, object)
    return data.insert_workouts_one.id
  } catch {
    await enqueueWorkoutInsert(object)
    throw new Error('Synchronisation reportée — réessayez quand vous serez en ligne.')
  }
}
