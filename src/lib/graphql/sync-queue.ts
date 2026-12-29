import { clampWorkoutEndedAt } from '@/lib/workout/workout-end-time'
import { FIND_MY_WORKOUT_BY_CLIENT_ID, INSERT_WORKOUT } from '@/lib/graphql/operations'
import { graphqlRequest } from '@/lib/graphql/request'
import { flushNutritionSyncQueue } from '@/lib/graphql/nutrition-sync-queue'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { db } from '@/lib/db/dexie'
import { isGraphqlMissingFieldError } from '@/lib/graphql/schema-errors'
import { normalizeInstanceEquipment } from '@/lib/workout/exercise-instance-key'
import { isSyncItemOwnedBy, resolveSyncQueueUserId } from '@/lib/graphql/sync-queue-owner'
import { isUnrecoverableNutritionSyncError } from '@/lib/graphql/nutrition-mutation-policy'
import type { SyncQueueItem } from '@/lib/db/dexie'
import type { WorkoutActivity } from '@/lib/activity/types'
import {
  getCurrentExerciseMergeMap,
  remapExerciseIdsDeep,
} from '@/lib/workout/exercise-merge-map'
import type { NhostClient } from '@nhost/nhost-js'

/** RS-P1-03 : au-delà, la séance passe en « échec » (récupération manuelle). */
export const MAX_WORKOUT_SYNC_ATTEMPTS = 5

export type WorkoutSyncFailureKind = 'retry' | 'permanent'

/** Erreur réseau / serveur temporaire → rejouable ; contrainte, permission, syntaxe → permanente. */
export function classifyWorkoutSyncError(error: unknown): WorkoutSyncFailureKind {
  // Message d'erreur serveur explicite : permanente même si le réseau vacille ensuite.
  if (isUnrecoverableNutritionSyncError(error)) return 'permanent'
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase()
  // Table des autres sports pas encore déployée : la séance attend, elle n'est jamais envoyée amputée.
  if (/field '(activity|feedback)' not found in type/.test(message)) return 'retry'
  if (
    message.includes('violates') ||
    message.includes('constraint') ||
    message.includes('validation-failed') ||
    message.includes('not found in type') ||
    message.includes('unexpected token')
  ) {
    return 'permanent'
  }
  // Réseau, 5xx, timeout ou inconnu : rejouable (plafonné par MAX_WORKOUT_SYNC_ATTEMPTS).
  return 'retry'
}

/** Nouvel état d'une entrée après un échec d'envoi. */
export function nextSyncItemStateAfterError(
  item: Pick<SyncQueueItem, 'attempts'>,
  error: unknown,
): Pick<SyncQueueItem, 'attempts' | 'failed' | 'lastError'> {
  const attempts = item.attempts + 1
  const kind = classifyWorkoutSyncError(error)
  const message = error instanceof Error ? error.message : String(error)
  return {
    attempts,
    failed: kind === 'permanent' || attempts >= MAX_WORKOUT_SYNC_ATTEMPTS,
    lastError: message.slice(0, 300),
  }
}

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
const OPTIONAL_WORKOUT_COLUMNS = ['coach_prescription_id', 'client_id', 'group_class_session_id'] as const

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

/** Marqueur refusé (schéma pas encore déployé, contrainte) : l'erreur nomme la relation ou la table. */
export function isAdjustmentError(error: unknown): boolean {
  return /adjustment/i.test(error instanceof Error ? error.message : String(error))
}

async function insertWorkoutObject(nhost: NhostClient, object: object): Promise<{
  insert_workouts_one: { id: string }
}> {
  try {
    return await insertWorkoutObjectWithDeviationFallback(nhost, object)
  } catch (error) {
    const clientId = (object as { client_id?: string }).client_id
    if (clientId && isDuplicateWorkoutClientIdError(error)) {
      const existingId = await findWorkoutIdByClientId(nhost, clientId)
      if (existingId) return { insert_workouts_one: { id: existingId } }
    }
    if ('adjustment' in object && isAdjustmentError(error)) {
      // La séance passe toujours avant son marqueur « allégée ».
      const withoutMarker: Record<string, unknown> = { ...object }
      delete withoutMarker.adjustment
      return insertWorkoutObject(nhost, withoutMarker)
    }
    const stripped = stripUnknownWorkoutColumns(object, error)
    if (!stripped) throw error
    return insertWorkoutObjectWithDeviationFallback(nhost, stripped)
  }
}

/** Écarts coach : colonnes retirées si le schéma déployé ne les connaît pas encore. */
async function insertWorkoutObjectWithDeviationFallback(nhost: NhostClient, object: object) {
  try {
    return await insertWorkoutObjectWithSetFallback(nhost, object)
  } catch (error) {
    if (!DEVIATION_FIELDS.some((field) => isGraphqlMissingFieldError(error, field))) {
      throw error
    }
    return insertWorkoutObjectWithSetFallback(nhost, stripDeviationFields(object))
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

let inFlightFlush: Promise<number> | null = null

/**
 * Rejoue la file hors ligne. Les appels concurrents (retour en ligne, montage de
 * `/app`, sync nutrition) partagent le même passage : sans cela une même entrée
 * pouvait être insérée deux fois avant sa suppression.
 * Renvoie le nombre de séances envoyées (à l'appelant de rafraîchir les séances).
 */
export function flushSyncQueue(nhost: NhostClient): Promise<number> {
  if (!inFlightFlush) {
    inFlightFlush = runFlushSyncQueue(nhost).finally(() => {
      inFlightFlush = null
    })
  }
  return inFlightFlush
}

/** RS-P1-03 : les entrées d'un autre compte sont gardées 30 jours (retour possible), puis purgées. */
export const FOREIGN_SYNC_ITEM_TTL_MS = 30 * 86_400_000

export function isExpiredForeignSyncItem(item: SyncQueueItem, userId: string | null, now = Date.now()) {
  if (!userId || item.userId == null || item.userId === userId) return false
  const created = Date.parse(item.createdAt)
  return Number.isFinite(created) && now - created > FOREIGN_SYNC_ITEM_TTL_MS
}

async function runFlushSyncQueue(nhost: NhostClient) {
  const userId = resolveSyncQueueUserId(nhost)
  const all = await db.syncQueue.orderBy('createdAt').toArray()
  for (const item of all) {
    if (item.id != null && isExpiredForeignSyncItem(item, userId)) {
      await db.syncQueue.delete(item.id)
    }
  }
  const pending = all.filter((item) => isSyncItemOwnedBy(item, userId))
  let sentWorkouts = 0

  for (const item of pending) {
    if (item.type !== 'insert_workout' || item.failed) {
      continue
    }

    try {
      // Ids d'exercices fusionnés entre-temps : racine + équipement figé avant envoi.
      const object = remapExerciseIdsDeep(
        JSON.parse(item.payload),
        getCurrentExerciseMergeMap(),
      ) as object
      await insertWorkoutObject(nhost, object)
      sentWorkouts += 1
      if (item.id != null) {
        await db.syncQueue.delete(item.id)
      }
    } catch (error) {
      if (item.id != null) {
        await db.syncQueue.update(item.id, nextSyncItemStateAfterError(item, error))
      }
    }
  }

  await flushNutritionSyncQueue(nhost)
  return sentWorkouts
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
  /** Cours collectif suivi en direct ; la base ignore un lien qui n'est plus valable. */
  groupClassSessionId?: string | null
  coachPrescriptionId?: string | null
  /** Identifiant généré au démarrage de la séance (idempotence, RS-P0-01). */
  clientId?: string | null
  /** Fin figée à « Terminer » ; défaut : maintenant. */
  endedAt?: string | null
  /** Séance allégée : marqueur lisible par la personne seule. */
  adjustmentLevel?: 'light' | 'easy' | null
  /** Autre sport que la musculation : ligne `workout_activities`. */
  activity?: Omit<WorkoutActivity, 'workout_id' | 'workout'> | null
  /** Ressenti de 1 à 10, lisible par la personne seule. */
  perceivedEffort?: number | null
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
}

/** Objet `workouts_insert_input` envoyé à Hasura (pur, testable). */
export function buildWorkoutInsertObject(draft: WorkoutDraftForSync, endedAt: string) {
  return {
    title: draft.title,
    started_at: draft.startedAt,
    ended_at: clampWorkoutEndedAt(draft.startedAt, draft.endedAt ?? endedAt),
    session_mode: draft.sessionMode ?? 'circuit',
    workout_template_id: draft.workoutTemplateId ?? null,
    coach_program_id: draft.coachProgramId ?? null,
    program_session_id: draft.programSessionId ?? null,
    coach_prescription_id: draft.coachPrescriptionId ?? null,
    ...(draft.groupClassSessionId ? { group_class_session_id: draft.groupClassSessionId } : {}),
    ...(draft.clientId ? { client_id: draft.clientId } : {}),
    ...(draft.adjustmentLevel ? { adjustment: { data: { level: draft.adjustmentLevel } } } : {}),
    ...(draft.activity ? { activity: { data: draft.activity } } : {}),
    ...(draft.perceivedEffort
      ? {
          feedback: {
            data: { perceived_effort: draft.perceivedEffort },
            // Une séance de cours automatique a pu léguer son ressenti juste avant.
            on_conflict: { constraint: 'workout_feedback_pkey', update_columns: ['perceived_effort'] },
          },
        }
      : {}),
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

/** RS-P1-03 : relance manuelle d'une séance en échec (remise à zéro puis envoi). */
export async function retryFailedWorkoutSync(nhost: NhostClient, itemId: number) {
  await db.syncQueue.update(itemId, { failed: false, attempts: 0, lastError: null })
  await flushSyncQueue(nhost)
}

/** RS-P1-03 : abandon explicite d'une séance en échec. */
export async function discardWorkoutSyncItem(itemId: number) {
  await db.syncQueue.delete(itemId)
}

export type PendingWorkoutSyncSummary = {
  pending: number
  failed: Array<{ id: number; title: string; createdAt: string; lastError: string | null }>
}

/** RS-P1-03 : résumé des séances en file pour l'utilisateur courant. */
export function summarizePendingWorkouts(
  items: SyncQueueItem[],
  userId: string | null,
): PendingWorkoutSyncSummary {
  const mine = items.filter((item) => item.type === 'insert_workout' && isSyncItemOwnedBy(item, userId))
  return {
    pending: mine.filter((item) => !item.failed).length,
    failed: mine
      .filter((item) => item.failed && item.id != null)
      .map((item) => {
        let title = 'Séance'
        try {
          const payload = JSON.parse(item.payload) as { title?: unknown }
          if (typeof payload.title === 'string' && payload.title.trim()) title = payload.title
        } catch {
          // payload illisible : titre générique
        }
        return { id: item.id!, title, createdAt: item.createdAt, lastError: item.lastError ?? null }
      }),
  }
}
