import type { NhostClient } from '@nhost/nhost-js'

import { db, type ActiveWorkoutDraft } from '@/lib/db/dexie'
import {
  isWorkoutSyncDeferredError,
  syncWorkoutDraft,
  type WorkoutDraftForSync,
} from '@/lib/graphql/sync-queue'
import { completeSavingDraft, getActiveDraftOwner } from '@/lib/workout/active-store'
import { buildEmomSlots, getEmomExercisesForSync } from '@/lib/workout/emom-circuit'
import { findSkippedPrescribedExercises } from '@/lib/workout/prescription-deviation'
import { adjustmentLevelOfDraft } from '@/lib/workout/session-level'
import { getValidatedExercisesForSync } from '@/lib/workout/workout-circuit'

/** Séries validées d'un brouillon terminé (EMOM : minutes journalisées). */
export function validatedExercisesOfDraft(draft: ActiveWorkoutDraft) {
  return draft.sessionMode === 'emom'
    ? getEmomExercisesForSync(
        draft.exercises,
        draft.emom?.minuteLogs ?? {},
        buildEmomSlots(draft.exercises),
      )
    : getValidatedExercisesForSync(draft.exercises)
}

/** Brouillon terminé → payload de `syncWorkoutDraft`. */
export function finishedDraftToSyncDraft(
  draft: ActiveWorkoutDraft,
  validatedExercises = validatedExercisesOfDraft(draft),
): WorkoutDraftForSync {
  return {
    title: draft.title,
    startedAt: draft.startedAt,
    endedAt: draft.endedAt ?? null,
    clientId: draft.clientId ?? null,
    sessionMode: draft.sessionMode ?? 'circuit',
    workoutTemplateId: draft.sourceTemplateId,
    coachProgramId: draft.coachProgramId,
    programSessionId: draft.programSessionId,
    groupClassSessionId: draft.groupClassSessionId,
    coachPrescriptionId: draft.coachPrescriptionId ?? null,
    adjustmentLevel: adjustmentLevelOfDraft(draft),
    exercises: [
      ...validatedExercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        equipment: exercise.equipment,
        trackingMode: exercise.trackingMode,
        // Écarts séance coach : uniquement pour une séance issue d'un programme.
        prescribedExerciseId: draft.programSessionId ? exercise.prescribedExerciseId ?? null : null,
        deviationReason: draft.programSessionId ? exercise.deviationReason ?? null : null,
        sets: exercise.sets.map((set) => ({
          setIndex: set.setIndex,
          setType: set.setType ?? 'normal',
          weightKg: set.weightKg ?? null,
          reps: set.reps ?? null,
          rpe: set.rpe ?? null,
          durationSeconds: set.durationSeconds ?? null,
          completedAt: set.completedAt ?? null,
        })),
      })),
      // Séance coach : exercices prévus non faits, gardés avec 0 série.
      ...(draft.programSessionId
        ? findSkippedPrescribedExercises(
            draft.sourceTemplateExerciseLineup ?? [],
            validatedExercises,
          ).map((exerciseId) => ({ exerciseId, skipped: true, sets: [] }))
        : []),
    ],
  }
}

export type FinishedDraftSaveResult =
  | { status: 'saved'; workoutId: string }
  | { status: 'queued' }

/**
 * Enregistre une séance terminée. Le brouillon « saving » n'est retiré qu'une fois
 * l'insert ou la mise en file confirmés ; sinon l'erreur remonte et il est conservé
 * pour une reprise au prochain lancement (RS-P0-02).
 */
export async function saveFinishedDraft(
  nhost: NhostClient,
  draft: ActiveWorkoutDraft,
  validatedExercises = validatedExercisesOfDraft(draft),
): Promise<FinishedDraftSaveResult> {
  try {
    const workoutId = await syncWorkoutDraft(nhost, finishedDraftToSyncDraft(draft, validatedExercises))
    await completeSavingDraft(draft.clientId)
    return { status: 'saved', workoutId }
  } catch (error) {
    if (isWorkoutSyncDeferredError(error)) {
      await completeSavingDraft(draft.clientId)
      return { status: 'queued' }
    }
    throw error
  }
}

/**
 * Reprise au lancement : une séance terminée dont l'enregistrement a été interrompu
 * (app tuée, échec d'écriture de la file) est renvoyée, sans être reproposée comme
 * séance en cours. Ignore le brouillon d'un autre compte.
 */
export async function recoverSavingDraft(
  nhost: NhostClient,
): Promise<'none' | FinishedDraftSaveResult['status'] | 'failed'> {
  const draft = await db.activeDraft.get('saving').catch(() => undefined)
  if (!draft) return 'none'
  const owner = getActiveDraftOwner()
  if (draft.userId && owner && draft.userId !== owner) return 'none'
  try {
    const result = await saveFinishedDraft(nhost, draft)
    return result.status
  } catch {
    return 'failed'
  }
}
