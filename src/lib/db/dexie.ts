import Dexie, { type EntityTable } from 'dexie'

import type { ActivityDraft } from '@/lib/activity/types'
import type { Food } from '@/lib/nutrition/types'
import type { EmomMinuteLog } from '@/lib/workout/emom-circuit'
import { normalizeSessionMode, type SessionMode } from '@/lib/workout/session-mode'

export type SyncQueueItem = {
  id?: number
  type:
    | 'insert_workout'
    | 'insert_meal_entry'
    | 'update_meal_entry'
    | 'delete_meal_entry'
    | 'upsert_food'
  payload: string
  createdAt: string
  attempts: number
  /** Propriétaire de l'entrée (absent sur les entrées antérieures). */
  userId?: string | null
  /** RS-P1-03 : dernière erreur d'envoi (message court). */
  lastError?: string | null
  /** RS-P1-03 : erreur permanente ou trop d'échecs → plus de rejeu automatique. */
  failed?: boolean
}

export type NutritionDayCache = {
  id: string
  userId: string
  date: string
  entries: Array<Record<string, unknown> & { id: string; pending?: boolean }>
  updatedAt: string
}

export type ActiveSetDraft = {
  setIndex: number
  setType: 'normal' | 'warmup' | 'failure'
  weightKg: number | null
  reps: number | null
  restSeconds?: number | null
  durationSeconds?: number | null
  distanceKm?: number | null
  rpe?: number | null
  targetRpe?: number | null
  /** Prescription du modèle (cibles affichées, non enregistrées dans la séance). */
  repsMax?: number | null
  tempo?: string | null
  targetPercent1rm?: number | null
  isAmrap?: boolean
  distanceM?: number | null
  /** Rang dans les séries prévues (séance dont le niveau a changé). */
  plannedIndex?: number
  /** Niveau appliqué à cette série (séance allégée). */
  adjustedLevel?: 'light' | 'easy'
  completedAt: string | null
}

export type ActiveExerciseDraft = {
  /** Identité locale de la ligne (uuid client, jamais envoyé à Hasura). */
  lineKey?: string
  exerciseId: string
  exerciseName: string
  exerciseNameFr?: string | null
  muscleGroup?: string | null
  /** Muscles secondaires (optionnel : brouillons antérieurs). */
  secondaryMuscleGroups?: string[] | null
  equipment?: string | null
  trackingMode?: string | null
  supersetId?: number | null
  emomGroupId?: number | null
  targetReps?: number | null
  targetWeightKg?: number | null
  defaultRestSeconds?: number
  /** Consignes du modèle pour l'exercice. */
  notes?: string | null
  coachOverlay?: {
    prescriptionExerciseId?: string | null
    coachComment?: string | null
    illustrationFileId?: string | null
    illustrationSource?: 'catalog_demo' | 'catalog_poster' | 'coach_upload' | null
  }
  /** Séance coach : exercice prévu quand l'athlète l'a remplacé. */
  prescribedExerciseId?: string | null
  /** Séance coach : raison de l'écart (douleur, matériel…). */
  deviationReason?: string | null
  /** Séance coach : cible prescrite affichée en gris (« 3 × 80 kg × 8 »). */
  prescribedSummary?: string | null
  sets: ActiveSetDraft[]
  /** Séance allégée : séries et cible EMOM d'origine. */
  plannedSets?: ActiveSetDraft[]
  plannedTarget?: { targetReps?: number | null; targetWeightKg?: number | null }
}

export type ActiveEmomDraft = {
  intervalSeconds: number
  totalMinutes: number
  startedAtMs: number
  phase?: 'countdown' | 'minute' | 'complete'
  countdownSecondsLeft?: number | null
  currentMinuteIndex: number
  secondsLeftInMinute: number
  emomEndsAt: number | null
  minuteLogs: Record<number, EmomMinuteLog>
}

export type ActiveWorkoutDraft = {
  /** `current` : séance en cours ; `saving` : séance terminée en attente d'enregistrement. */
  id: 'current' | 'saving'
  status?: 'active' | 'saving'
  /** Fin de séance figée au moment de « Terminer » (brouillon `saving`). */
  endedAt?: string
  /** Identifiant client de la séance, envoyé comme `workouts.client_id` (idempotence). */
  clientId?: string
  /** Utilisateur propriétaire du brouillon (RS-P1-01). */
  userId?: string
  title: string
  startedAt: string
  sessionMode?: SessionMode
  /** Version choisie : comme prévu, allégée ou douce. */
  sessionLevel?: 'planned' | 'light' | 'easy'
  emom?: ActiveEmomDraft
  defaultRestSeconds?: number
  sourceTemplateId?: string | null
  coachProgramId?: string | null
  programSessionId?: string | null
  groupClassSessionId?: string | null
  sourceTemplateExerciseLineup?: Array<{
    exerciseId: string
    exerciseName: string
    exerciseNameFr?: string | null
    /** Absent dans les brouillons créés avant la gestion multi-équipement. */
    equipment?: string | null
  }> | null
  coachPrescriptionId?: string | null
  activeStepIndex?: number
  lastCompletedStep?: {
    exerciseIndex: number
    setIndex: number
  } | null
  exercises: ActiveExerciseDraft[]
}

export type SessionImportDraft = {
  id: string
  userId: string
  source: 'image' | 'text' | 'table'
  /** ImportedSession sérialisé + décisions de revue (jamais d'image). */
  payload: unknown
  createdAt: number
  updatedAt: number
}

class RCoachDB extends Dexie {
  syncQueue!: EntityTable<SyncQueueItem, 'id'>
  activeDraft!: EntityTable<ActiveWorkoutDraft, 'id'>
  nutritionDayCache!: EntityTable<NutritionDayCache, 'id'>
  foodsCache!: EntityTable<Food, 'id'>
  importDrafts!: EntityTable<SessionImportDraft, 'id'>
  /** Séance d'un autre sport en cours (`src/lib/activity/activity-store.ts`). */
  activityDraft!: EntityTable<ActivityDraft, 'id'>

  constructor() {
    super('rcoach-v2')

    this.version(1).stores({
      syncQueue: '++id, type, createdAt',
      activeDraft: 'id',
    })

    this.version(2)
      .stores({
        syncQueue: '++id, type, createdAt',
        activeDraft: 'id',
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<ActiveWorkoutDraft, 'current'>('activeDraft')
          .toCollection()
          .modify((draft) => {
            draft.activeStepIndex = draft.activeStepIndex ?? 0

            for (const exercise of draft.exercises) {
              exercise.defaultRestSeconds =
                exercise.defaultRestSeconds ?? draft.defaultRestSeconds ?? 90

              for (const set of exercise.sets) {
                const legacySet = set as ActiveSetDraft & { completedAt?: string | null }
                legacySet.completedAt = legacySet.completedAt ?? null
              }
            }
          })
      })

    this.version(3).stores({
      syncQueue: '++id, type, createdAt',
      activeDraft: 'id',
      nutritionDayCache: 'date',
    })

    this.version(4).stores({
      syncQueue: '++id, type, createdAt',
      activeDraft: 'id',
      nutritionDayCache: 'date',
      foodsCache: 'id, name, barcode, off_product_id',
    })

    this.version(5).stores({
      syncQueue: '++id, type, createdAt',
      activeDraft: 'id',
      nutritionDayCache: null,
      foodsCache: 'id, name, barcode, off_product_id',
    })

    this.version(6).stores({
      syncQueue: '++id, type, createdAt',
      activeDraft: 'id',
      nutritionDayCache: 'id, userId, date',
      foodsCache: 'id, name, barcode, off_product_id',
    })

    this.version(7)
      .stores({
        syncQueue: '++id, type, createdAt',
        activeDraft: 'id',
        nutritionDayCache: 'id, userId, date',
        foodsCache: 'id, name, barcode, off_product_id',
      })
      .upgrade(async (transaction) => {
        await transaction.table('nutritionDayCache').clear()
      })

    this.version(8)
      .stores({
        syncQueue: '++id, type, createdAt',
        activeDraft: 'id',
        nutritionDayCache: 'id, userId, date',
        foodsCache: 'id, name, barcode, off_product_id',
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<ActiveWorkoutDraft, 'current'>('activeDraft')
          .toCollection()
          .modify((draft) => {
            draft.sessionMode = normalizeSessionMode(draft.sessionMode)
          })
      })

    this.version(9).stores({
      syncQueue: '++id, type, createdAt',
      activeDraft: 'id',
      nutritionDayCache: 'id, userId, date',
      foodsCache: 'id, name, barcode, off_product_id',
      importDrafts: 'id, userId, updatedAt',
    })

    this.version(10).stores({ activityDraft: 'id' })
  }
}

export const db = new RCoachDB()
