import { FIND_MY_WORKOUT_BY_CLIENT_ID, INSERT_WORKOUT } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { flushNutritionSyncQueue } from '@/lib/graphql/nutrition-sync-queue'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { db } from '@/lib/db/dexie'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'
import { isSyncItemOwnedBy, resolveSyncQueueUserId } from '@/lib/graphql/sync-queue-owner'
import type { NhostClient } from '@nhost/nhost-js'

export async function enqueueWorkoutInsert(payload: object, userId: string | null = null) {
  await db.syncQueue.add({
    type: 'insert_workout',
    userId,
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

/** Colonnes ajoutées récemment : retirées si le schéma déployé ne les connaît pas encore. */
const OPTIONAL_WORKOUT_COLUMNS = ['coach_prescription_id', 'client_id'] as const

export function stripUnknownWorkoutColumns(object: object, error: unknown): object | null {
  const missing = OPTIONAL_WORKOUT_COLUMNS.filter(
    (column) => column in object && isGraphqlMissingFieldError(error, column),
  )
  if (missing.length === 0) return null
  const next: Record<string, unknown> = { ...object }
  for (const column of missing) delete next[column]
  return next
}

const WORKOUT_CLIENT_ID_CONSTRAINT = 'workouts_user_client_id_key'

/** Rejeu d'une séance déjà insérée (réponse perdue) : violation d'unicité sur client_id. */
export function isDuplicateWorkoutClientIdError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes(WORKOUT_CLIENT_ID_CONSTRAINT)
}

async function findWorkoutIdByClientId(
  nhost: NhostClient,
  clientId: string,
): Promise<string | null> {
  const userId = resolveSyncQueueUserId(nhost)
  if (!userId) return null
  const data = await graphqlRequest<{ workouts: Array<{ id: string }> }>(
    nhost,
    FIND_MY_WORKOUT_BY_CLIENT_ID,
    { userId, clientId },
  )
  return data.workouts[0]?.id ?? null
}

async function insertWorkoutObject(nhost: NhostClient, object: object): Promise<{
  insert_workouts_one: { id: string }
}> {
  try {
    return await insertWorkoutObjectWithSetFallback(nhost, object)
  } catch (error) {
    const clientId = (object as { client_id?: string }).client_id
    if (clientId && isDuplicateWorkoutClientIdError(error)) {
      const existingId = await findWorkoutIdByClientId(nhost, clientId)
      if (existingId) return { insert_workouts_one: { id: existingId } }
    }
    const stripped = stripUnknownWorkoutColumns(object, error)
    if (!stripped) throw error
    return insertWorkoutObjectWithSetFallback(nhost, stripped)
  }
}

async function insertWorkoutObjectWithSetFallback(nhost: NhostClient, object: object) {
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

let inFlightFlush: Promise<void> | null = null

/**
 * Rejoue la file hors ligne. Les appels concurrents (retour en ligne, montage de
 * `/app`, sync nutrition) partagent le même passage : sans cela une même entrée
 * pouvait être insérée deux fois avant sa suppression.
 */
export function flushSyncQueue(nhost: NhostClient): Promise<void> {
  if (!inFlightFlush) {
    inFlightFlush = runFlushSyncQueue(nhost).finally(() => {
      inFlightFlush = null
    })
  }
  return inFlightFlush
}

async function runFlushSyncQueue(nhost: NhostClient) {
  const userId = resolveSyncQueueUserId(nhost)
  const pending = (await db.syncQueue.orderBy('createdAt').toArray()).filter((item) =>
    isSyncItemOwnedBy(item, userId),
  )

  for (const item of pending) {
    if (item.type !== 'insert_workout') {
      continue
    }

    try {
      const object = JSON.parse(item.payload) as object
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

/** `sets.weight_kg` est NUMERIC(6, 2) : au-delà, Postgres rejette l'insert. */
const MAX_WEIGHT_KG = 9999.99

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/**
 * Normalise les valeurs saisies avant envoi : une valeur NaN, négative ou décimale
 * sur une colonne entière (`reps`, `duration_seconds`) faisait échouer l'insert,
 * qui partait alors en file hors ligne et échouait indéfiniment (séance jamais
 * enregistrée).
 */
export function sanitizeSetValuesForSync(set: {
  weightKg: number | null
  reps: number | null
  rpe?: number | null
  durationSeconds?: number | null
}) {
  const weight = finiteOrNull(set.weightKg)
  const reps = finiteOrNull(set.reps)
  const rpe = finiteOrNull(set.rpe)
  const duration = finiteOrNull(set.durationSeconds)
  return {
    weight_kg:
      weight != null && weight >= 0 && weight <= MAX_WEIGHT_KG ? Math.round(weight * 100) / 100 : null,
    reps: reps != null && reps >= 0 ? Math.round(reps) : null,
    rpe: rpe != null && rpe >= 1 && rpe <= 10 ? rpe : null,
    duration_seconds: duration != null && duration >= 0 ? Math.round(duration) : null,
  }
}

export type WorkoutDraftForSync = {
  title: string
  startedAt: string
  sessionMode?: string
  workoutTemplateId?: string | null
  coachProgramId?: string | null
  programSessionId?: string | null
  coachPrescriptionId?: string | null
  /** Identifiant généré au démarrage de la séance (idempotence, RS-P0-01). */
  clientId?: string | null
  /** Fin figée à « Terminer » ; défaut : maintenant. */
  endedAt?: string | null
  exercises: Array<{
    exerciseId: string
    equipment?: string | null
    trackingMode?: string | null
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
}

/** Objet `workouts_insert_input` envoyé à Hasura (pur, testable). */
export function buildWorkoutInsertObject(draft: WorkoutDraftForSync, endedAt: string) {
  return {
    title: draft.title,
    started_at: draft.startedAt,
    ended_at: draft.endedAt ?? endedAt,
    session_mode: draft.sessionMode ?? 'circuit',
    workout_template_id: draft.workoutTemplateId ?? null,
    coach_program_id: draft.coachProgramId ?? null,
    program_session_id: draft.programSessionId ?? null,
    coach_prescription_id: draft.coachPrescriptionId ?? null,
    ...(draft.clientId ? { client_id: draft.clientId } : {}),
    workout_exercises: {
      data: draft.exercises.map((exercise, sortOrder) => ({
        sort_order: sortOrder,
        exercise_id: exercise.exerciseId,
        equipment: normalizeInstanceEquipment(exercise.equipment),
        ...(exercise.trackingMode
          ? { tracking_mode: exercise.trackingMode }
          : {}),
        sets: {
          data: exercise.sets.map((set) => ({
            set_index: set.setIndex,
            set_type: set.setType,
            ...sanitizeSetValuesForSync(set),
            completed_at: set.completedAt ?? null,
          })),
        },
      })),
    },
  }
}

export async function syncWorkoutDraft(
  nhost: NhostClient,
  draft: WorkoutDraftForSync,
): Promise<string> {
  const object = buildWorkoutInsertObject(draft, new Date().toISOString())

  try {
    const data = await insertWorkoutObject(nhost, object)
    return data.insert_workouts_one.id
  } catch {
    // Si la mise en file échoue (quota, mode privé), l'erreur remonte telle quelle :
    // l'appelant conserve alors le brouillon (RS-P0-02).
    await enqueueWorkoutInsert(object, resolveSyncQueueUserId(nhost))
    throw new WorkoutSyncDeferredError()
  }
}

/** Séance mise en file hors ligne : elle sera envoyée au retour du réseau. */
export class WorkoutSyncDeferredError extends Error {
  constructor() {
    super('Synchronisation reportée — la séance sera envoyée au retour du réseau.')
    this.name = 'WorkoutSyncDeferredError'
  }
}

export function isWorkoutSyncDeferredError(error: unknown): error is WorkoutSyncDeferredError {
  return error instanceof WorkoutSyncDeferredError
}
