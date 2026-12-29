import { create } from 'zustand'

import { trackFunnelStep } from '@/lib/analytics/funnel'
import { clampWorkoutEndedAt } from '@/lib/workout/workout-end-time'
import { prefillFollowingSets } from '@/lib/workout/prefill-following-sets'
import { toast } from 'sonner'
import {
  createLineKey,
  DUPLICATE_LINE_TOAST,
  ensureLineKeys,
  hasDuplicateInstance,
} from '@/lib/workout/line-key'
import { db, type ActiveExerciseDraft, type ActiveSetDraft, type ActiveWorkoutDraft } from '@/lib/db/dexie'
import {
  applyEmomGroupMembership as mergeEmomGroupMembership,
  cleanupEmomGroupAfterRemoval,
  compactEmomGroupBlocks,
  removeExerciseFromEmomGroup,
} from '@/lib/workout/exercise-emom-group'
import {
  applySupersetMembership as mergeSupersetMembership,
  cleanupSupersetAfterRemoval,
  compactSupersetBlocks,
  removeExerciseFromSuperset,
} from '@/lib/workout/exercise-superset'
import {
  createInitialEmomState,
  logEmomMinuteState,
  normalizeEmomState,
  skipToNextMinuteState,
  syncEmomSecondsLeft,
  tickEmomState,
  type EmomTimerState,
} from '@/lib/workout/emom-store'
import { handleEmomTickEvents } from '@/lib/workout/emom-timer-feedback'
import {
  replaceActiveExercise,
  setActiveExerciseEquipment,
  setActiveExerciseTrackingMode,
} from '@/lib/workout/replace-exercise'
import {
  defaultLineEquipment,
  normalizeInstanceEquipment,
} from '@/lib/workout/exercise-instance-key'
import {
  isHoldCapableExercise,
} from '@/lib/workout/exercise-tracking'
import {
  playRestCompleteBeep,
  warmUpRestTimerAudio,
} from '@/lib/workout/rest-timer-audio'
import { notifyRestComplete } from '@/lib/workout/timer-haptics'
import {
  DEFAULT_EMOM_INTERVAL_SECONDS,
  DEFAULT_SESSION_MODE,
  normalizeSessionMode,
  type SessionMode,
} from '@/lib/workout/session-mode'
import {
  buildCircuitSteps,
  findLastCompletedStep,
  findNextStepIndexAfter,
  getStepRestSeconds,
  getStepLabel,
  isWorkoutComplete,
  resolveLastCompletedStep,
  type CircuitStep,
} from '@/lib/workout/workout-circuit'
import {
  snapshotExerciseLineup,
  type TemplateExerciseLineSnapshot,
} from '@/lib/workout/template-lineup'
import { applyLevelToExercises, type SessionLevel } from '@/lib/workout/session-level'
import {
  insertGeneratedWarmups,
  isWarmupGeneratorEligible,
  type WarmupInsertResult,
} from '@/lib/workout/warmup-sets'

export type ActiveSet = ActiveSetDraft
export type ActiveExerciseEntry = ActiveExerciseDraft
export type ActiveEmomState = EmomTimerState

export type StartWorkoutOptions = {
  sessionMode?: SessionMode
  coachProgramId?: string | null
  programSessionId?: string | null
  /** Contenu d'un cours collectif réservé : la séance suivie remplacera l'automatique. */
  groupClassSessionId?: string | null
  /** Version de la séance choisie avant de démarrer. */
  sessionLevel?: SessionLevel
  emom?: {
    intervalSeconds: number
    totalMinutes: number
    countdownSeconds?: number
  }
}

type CompleteStepValues = {
  weightKg?: number | null
  reps?: number | null
  rpe?: number | null
  durationSeconds?: number | null
  setType?: ActiveSet['setType']
  /** Série validée depuis la notification, app en arrière-plan : heure réelle (ISO). */
  completedAt?: string
}

export const DEFAULT_HOLD_SECONDS = 30

function createRestTimerState(seconds: number, startedAtMs = Date.now()) {
  const normalized = Math.max(0, Math.round(seconds))

  if (normalized <= 0) {
    return clearRestTimerState()
  }

  return {
    isResting: true,
    restSecondsLeft: normalized,
    restTargetSeconds: normalized,
    restEndsAt: startedAtMs + normalized * 1_000,
  }
}

function clearRestTimerState() {
  return {
    isResting: false,
    restSecondsLeft: 0,
    restTargetSeconds: 0,
    restEndsAt: null as number | null,
  }
}

function createHoldTimerState(
  seconds: number,
  holdingStep: CircuitStep,
  startedAtMs = Date.now(),
) {
  const normalized = Math.max(1, Math.round(seconds))

  return {
    isHolding: true,
    holdSecondsLeft: normalized,
    holdTargetSeconds: normalized,
    holdEndsAt: startedAtMs + normalized * 1_000,
    holdingStep,
  }
}

function clearHoldTimerState() {
  return {
    isHolding: false,
    holdSecondsLeft: 0,
    holdTargetSeconds: 0,
    holdEndsAt: null as number | null,
    holdingStep: null as CircuitStep | null,
  }
}

function syncRestSecondsLeft(restEndsAt: number | null) {
  if (restEndsAt == null) {
    return 0
  }

  return Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1_000))
}

function syncHoldSecondsLeft(holdEndsAt: number | null) {
  if (holdEndsAt == null) {
    return 0
  }

  return Math.max(0, Math.ceil((holdEndsAt - Date.now()) / 1_000))
}

const IDLE_TIMER_STATE = {
  ...clearRestTimerState(),
  ...clearHoldTimerState(),
}

type PersistableState = Pick<
  ActiveWorkoutState,
  | 'title'
  | 'startedAt'
  | 'sessionMode'
  | 'emom'
  | 'defaultRestSeconds'
  | 'sourceTemplateId'
  | 'sourceTemplateExerciseLineup'
  | 'coachProgramId'
  | 'programSessionId'
  | 'groupClassSessionId'
  | 'coachPrescriptionId'
  | 'exercises'
  | 'activeStepIndex'
  | 'lastCompletedStep'
>

type ActiveWorkoutState = {
  title: string
  startedAt: string | null
  sessionMode: SessionMode
  sessionLevel: SessionLevel
  emom: ActiveEmomState | null
  defaultRestSeconds: number
  sourceTemplateId: string | null
  sourceTemplateExerciseLineup: TemplateExerciseLineSnapshot[] | null
  coachProgramId: string | null
  programSessionId: string | null
  groupClassSessionId: string | null
  coachPrescriptionId: string | null
  /** Identifiant généré au démarrage : rend l'enregistrement idempotent (RS-P0-01). */
  clientId: string | null
  exercises: ActiveExerciseEntry[]
  activeStepIndex: number
  lastCompletedStep: CircuitStep | null
  restSecondsLeft: number
  restTargetSeconds: number
  restEndsAt: number | null
  isResting: boolean
  isHolding: boolean
  holdSecondsLeft: number
  holdTargetSeconds: number
  holdEndsAt: number | null
  holdingStep: CircuitStep | null
  /** `true` si un brouillon vient d'être restauré (séance reprise après fermeture). */
  hydrate: () => Promise<boolean>
  /** Remap d'ids fusionnés sur l'état en mémoire (pas de relecture Dexie en pleine séance). */
  applyExerciseRemap: (
    remap: (draft: {
      exercises: ActiveExerciseEntry[]
      sourceTemplateExerciseLineup: TemplateExerciseLineSnapshot[] | null
    }) => {
      exercises: ActiveExerciseEntry[]
      sourceTemplateExerciseLineup: TemplateExerciseLineSnapshot[] | null
    },
  ) => Promise<boolean>
  startWorkout: (title: string, options?: StartWorkoutOptions) => Promise<void>
  startWorkoutFromTemplate: (
    title: string,
    exercises: ActiveExerciseEntry[],
    defaultRestSeconds?: number,
    sourceTemplateId?: string | null,
    options?: StartWorkoutOptions,
  ) => Promise<void>
  startWorkoutFromPrescription: (
    title: string,
    exercises: ActiveExerciseEntry[],
    coachPrescriptionId: string,
    defaultRestSeconds?: number,
    options?: StartWorkoutOptions,
  ) => Promise<void>
  addExercise: (exercise: {
    id: string
    /** `lineKey` pré-généré par le picker (scroll vers la nouvelle ligne). */
    lineKey?: string
    name: string
    name_fr?: string | null
    muscle_group?: string | null
    secondary_muscle_groups?: string[] | null
    equipment?: string | null
    tracking_mode?: string | null
  }) => Promise<void>
  removeExercise: (exerciseIndex: number) => Promise<void>
  setExerciseEquipment: (
    exerciseIndex: number,
    equipment: string,
    catalog?: Parameters<typeof setActiveExerciseEquipment>[2],
  ) => Promise<void>
  setExerciseTrackingMode: (
    exerciseIndex: number,
    trackingMode: string,
  ) => Promise<void>
  replaceExercise: (
    exerciseIndex: number,
    exercise: {
      id: string
      name: string
      name_fr?: string | null
      muscle_group?: string | null
      secondary_muscle_groups?: string[] | null
      equipment?: string | null
    },
  ) => Promise<void>
  setExerciseDeviationReason: (exerciseIndex: number, reason: string | null) => Promise<void>
  reorderExercises: (fromIndex: number, toIndex: number) => Promise<void>
  updateExerciseDefaultRest: (exerciseIndex: number, restSeconds: number) => Promise<void>
  applySupersetMembership: (anchorIndex: number, partnerIndices: number[]) => Promise<void>
  removeFromSuperset: (exerciseIndex: number) => Promise<void>
  applyEmomGroupMembership: (anchorIndex: number, partnerIndices: number[]) => Promise<void>
  removeFromEmomGroup: (exerciseIndex: number) => Promise<void>
  updateExerciseTargetReps: (exerciseIndex: number, targetReps: number | null) => Promise<void>
  updateExerciseTargetWeight: (
    exerciseIndex: number,
    targetWeightKg: number | null,
  ) => Promise<void>
  tickEmom: () => void
  logEmomMinute: (minuteIndex?: number) => Promise<void>
  skipEmomMinute: () => Promise<void>
  /** Change la version de la séance ; les séries validées ne bougent pas. */
  applySessionLevel: (level: SessionLevel) => Promise<void>
  updatePlannedSet: (
    exerciseIndex: number,
    setIndex: number,
    patch: Partial<ActiveSet>,
  ) => Promise<void>
  addPlannedSet: (exerciseIndex: number) => Promise<void>
  /** Spec workout-warmup-generator : séries d'échauffement avant la 1re série de travail. */
  generateWarmupForExercise: (exerciseIndex: number) => Promise<WarmupInsertResult['status'] | 'unavailable'>
  removePlannedSet: (exerciseIndex: number, setIndex: number) => Promise<void>
  reorderPlannedSets: (
    exerciseIndex: number,
    fromIndex: number,
    toIndex: number,
  ) => Promise<void>
  completeCurrentStep: (values?: CompleteStepValues) => Promise<void>
  completeStep: (
    exerciseIndex: number,
    setIndex: number,
    values?: CompleteStepValues,
  ) => Promise<void>
  uncompleteStep: (exerciseIndex: number, setIndex: number) => Promise<void>
  goToStep: (stepIndex: number) => void
  startRest: (seconds: number) => void
  adjustRest: (deltaSeconds: number) => void
  tickRest: () => void
  /** `silent` : déjà signalé par la notification, ni bip ni vibration. */
  skipRest: (options?: { silent?: boolean }) => void
  startHold: (exerciseIndex: number, setIndex: number, options?: { startedAtMs?: number }) => void
  stopHold: () => Promise<void>
  tickHold: () => void
  /** RS-P2-02 : `endedAt` explicite (ex. heure de la dernière série), borné au début +24 h. */
  finishWorkout: (options?: { endedAt?: string }) => Promise<ActiveWorkoutDraft | null>
  cancelWorkout: () => Promise<void>
  getCircuitSteps: () => CircuitStep[]
  getCurrentStep: () => CircuitStep | null
  getNextStepLabel: () => string | null
}

/** Deux lignes identiques sont autorisées : on prévient seulement. */
function notifyIfDuplicateInstance(
  exercises: ActiveExerciseEntry[],
  exerciseId: string,
  equipment: string | null | undefined,
  ignoreIndex?: number,
) {
  if (hasDuplicateInstance(exercises, exerciseId, equipment, ignoreIndex)) {
    toast(DUPLICATE_LINE_TOAST)
  }
}

function createEmptySet(
  setIndex: number,
  defaultRestSeconds: number,
  options?: { timed?: boolean },
): ActiveSet {
  return {
    setIndex,
    setType: 'normal',
    weightKg: null,
    reps: null,
    durationSeconds: options?.timed ? DEFAULT_HOLD_SECONDS : null,
    restSeconds: defaultRestSeconds,
    completedAt: null,
  }
}

function reindexExerciseSets(sets: ActiveSet[]): ActiveSet[] {
  return sets.map((set, index) => ({ ...set, setIndex: index }))
}

async function applyExerciseSetsChange(
  get: () => ActiveWorkoutState,
  set: (partial: Partial<ActiveWorkoutState>) => void,
  exerciseIndex: number,
  nextSets: ActiveSet[],
) {
  const exercises = get().exercises.map((exercise, index) =>
    index === exerciseIndex
      ? { ...exercise, sets: reindexExerciseSets(nextSets) }
      : exercise,
  )
  const { activeStepIndex, lastCompletedStep } = syncWorkoutProgress(
    exercises,
    get().lastCompletedStep,
  )

  set({ exercises, activeStepIndex, lastCompletedStep })
  await persistDraft(get, {
    title: get().title,
    startedAt: get().startedAt,
    defaultRestSeconds: get().defaultRestSeconds,
    exercises,
    activeStepIndex,
    lastCompletedStep,
  })
}

/** Propriétaire du brouillon (RS-P1-01) : renseigné par l'AuthProvider. */
let draftOwnerUserId: string | null = null

export function setActiveDraftOwner(userId: string | null) {
  draftOwnerUserId = userId
}

export function getActiveDraftOwner() {
  return draftOwnerUserId
}

export function createWorkoutClientId(): string {
  return crypto.randomUUID()
}

/**
 * Séance terminée et enregistrée (ou mise en file) : on retire le brouillon « saving »
 * seulement s'il s'agit bien de celle-ci (RS-P0-02).
 */
export async function completeSavingDraft(clientId: string | null | undefined) {
  const saving = await db.activeDraft.get('saving').catch(() => undefined)
  if (!saving) return
  if (clientId && saving.clientId && saving.clientId !== clientId) return
  await db.activeDraft.delete('saving').catch(() => undefined)
}

export function isRestorableDraft(draft: unknown): draft is ActiveWorkoutDraft {
  if (!draft || typeof draft !== 'object') {
    return false
  }
  const candidate = draft as Partial<ActiveWorkoutDraft>
  if (typeof candidate.startedAt !== 'string' || Number.isNaN(Date.parse(candidate.startedAt))) {
    return false
  }
  if (!Array.isArray(candidate.exercises)) {
    return false
  }
  return candidate.exercises.every(
    (exercise) =>
      exercise != null &&
      typeof exercise === 'object' &&
      typeof exercise.exerciseId === 'string' &&
      Array.isArray(exercise.sets),
  )
}

async function persistDraft(
  get: () => ActiveWorkoutState,
  state: Omit<
    PersistableState,
    | 'sourceTemplateId'
    | 'sourceTemplateExerciseLineup'
    | 'coachProgramId'
    | 'programSessionId'
    | 'groupClassSessionId'
    | 'coachPrescriptionId'
    | 'sessionMode'
    | 'emom'
  > & {
    sessionMode?: SessionMode
    emom?: ActiveEmomState | null
    sourceTemplateId?: string | null
    sourceTemplateExerciseLineup?: TemplateExerciseLineSnapshot[] | null
    coachProgramId?: string | null
    programSessionId?: string | null
    coachPrescriptionId?: string | null
    clientId?: string | null
  },
) {
  if (!state.startedAt) {
    return
  }

  const sourceTemplateId =
    state.sourceTemplateId !== undefined
      ? state.sourceTemplateId
      : get().sourceTemplateId
  const sourceTemplateExerciseLineup =
    state.sourceTemplateExerciseLineup !== undefined
      ? state.sourceTemplateExerciseLineup
      : get().sourceTemplateExerciseLineup
  const coachProgramId =
    state.coachProgramId !== undefined
      ? state.coachProgramId
      : get().coachProgramId
  const programSessionId =
    state.programSessionId !== undefined
      ? state.programSessionId
      : get().programSessionId
  const coachPrescriptionId =
    state.coachPrescriptionId !== undefined
      ? state.coachPrescriptionId
      : get().coachPrescriptionId

  await db.activeDraft.put({
    id: 'current',
    title: state.title,
    startedAt: state.startedAt,
    sessionMode: state.sessionMode ?? get().sessionMode,
    sessionLevel: get().sessionLevel,
    emom: (state.emom !== undefined ? state.emom : get().emom) ?? undefined,
    defaultRestSeconds: state.defaultRestSeconds,
    sourceTemplateId,
    sourceTemplateExerciseLineup,
    coachProgramId,
    programSessionId,
    groupClassSessionId: get().groupClassSessionId,
    coachPrescriptionId,
    clientId: (state.clientId !== undefined ? state.clientId : get().clientId) ?? undefined,
    ...(draftOwnerUserId ? { userId: draftOwnerUserId } : {}),
    activeStepIndex: state.activeStepIndex,
    lastCompletedStep: state.lastCompletedStep,
    exercises: state.exercises,
  })
}

function resolveStartWorkoutState(options?: StartWorkoutOptions) {
  const sessionMode = normalizeSessionMode(options?.sessionMode)
  const emom =
    sessionMode === 'emom' && options?.emom
      ? createInitialEmomState(
          options.emom.intervalSeconds ?? DEFAULT_EMOM_INTERVAL_SECONDS,
          options.emom.totalMinutes,
          { countdownSeconds: options.emom.countdownSeconds },
        )
      : null

  return { sessionMode, emom }
}

function compactExercisesAfterStructureChange(
  sessionMode: SessionMode,
  exercises: ActiveExerciseEntry[],
) {
  return sessionMode === 'emom'
    ? compactEmomGroupBlocks(exercises)
    : compactSupersetBlocks(exercises)
}

function cleanupExercisesAfterRemoval(
  sessionMode: SessionMode,
  exercises: ActiveExerciseEntry[],
) {
  return sessionMode === 'emom'
    ? cleanupEmomGroupAfterRemoval(exercises)
    : cleanupSupersetAfterRemoval(exercises)
}

function syncWorkoutProgress(
  exercises: ActiveExerciseEntry[],
  storedLastCompleted: CircuitStep | null,
  preferLastCompleted?: CircuitStep | null,
): { activeStepIndex: number; lastCompletedStep: CircuitStep | null } {
  const steps = buildCircuitSteps(exercises)
  const lastCompletedStep =
    preferLastCompleted ??
    resolveLastCompletedStep(exercises, storedLastCompleted)
  const nextIndex = findNextStepIndexAfter(steps, exercises, lastCompletedStep)

  return {
    lastCompletedStep,
    activeStepIndex: nextIndex ?? Math.max(steps.length - 1, 0),
  }
}

function syncAfterExerciseStructureChange(exercises: ActiveExerciseEntry[]) {
  const lastCompletedStep = findLastCompletedStep(exercises)
  return syncWorkoutProgress(exercises, lastCompletedStep, lastCompletedStep)
}

function advanceAfterRest(
  get: () => ActiveWorkoutState,
  set: (partial: Partial<ActiveWorkoutState>) => void,
  options?: { naturalEnd?: boolean; silent?: boolean },
) {
  if (options?.silent) {
    // Rien à signaler.
  } else if (options?.naturalEnd) {
    notifyRestComplete()
  } else {
    void playRestCompleteBeep()
  }

  const { exercises, lastCompletedStep } = get()
  const steps = buildCircuitSteps(exercises)
  const nextIndex = findNextStepIndexAfter(steps, exercises, lastCompletedStep)

  if (nextIndex == null) {
    set(clearRestTimerState())
    return
  }

  set({
    activeStepIndex: nextIndex,
    ...clearRestTimerState(),
  })

  void persistDraft(get, {
    title: get().title,
    startedAt: get().startedAt,
    defaultRestSeconds: get().defaultRestSeconds,
    exercises: get().exercises,
    activeStepIndex: nextIndex,
    lastCompletedStep: get().lastCompletedStep,
  })
}

export const useActiveWorkoutStore = create<ActiveWorkoutState>((set, get) => ({
  title: '',
  startedAt: null,
  sessionMode: DEFAULT_SESSION_MODE,
  sessionLevel: 'planned',
  emom: null,
  defaultRestSeconds: 90,
  sourceTemplateId: null,
  sourceTemplateExerciseLineup: null,
  coachProgramId: null,
  programSessionId: null,
  groupClassSessionId: null,
  coachPrescriptionId: null,
  clientId: null,
  exercises: [],
  activeStepIndex: 0,
  lastCompletedStep: null,
  restSecondsLeft: 0,
  restTargetSeconds: 0,
  restEndsAt: null,
  isResting: false,
  isHolding: false,
  holdSecondsLeft: 0,
  holdTargetSeconds: 0,
  holdEndsAt: null,
  holdingStep: null,

  getCircuitSteps: () => buildCircuitSteps(get().exercises),

  getCurrentStep: () => {
    const steps = buildCircuitSteps(get().exercises)
    return steps[get().activeStepIndex] ?? null
  },

  getNextStepLabel: () => {
    const steps = buildCircuitSteps(get().exercises)
    const nextIndex = findNextStepIndexAfter(
      steps,
      get().exercises,
      get().lastCompletedStep,
    )
    return getStepLabel(get().exercises, nextIndex != null ? steps[nextIndex] ?? null : null)
  },

  hydrate: async () => {
    let draft: ActiveWorkoutDraft | undefined
    try {
      draft = await db.activeDraft.get('current')
    } catch {
      return false
    }
    if (!draft) {
      return false
    }
    if (!isRestorableDraft(draft)) {
      // Brouillon corrompu (écriture interrompue, ancien schéma) : on le jette plutôt que
      // de faire planter la page séance à chaque ouverture.
      await db.activeDraft.delete('current').catch(() => undefined)
      return false
    }
    if (get().startedAt && get().startedAt !== draft.startedAt) {
      // Une autre séance a démarré pendant la lecture : ne pas l'écraser.
      return false
    }
    if (draft.userId && draftOwnerUserId && draft.userId !== draftOwnerUserId) {
      // RS-P1-01 : brouillon d'un autre compte (session expirée sans déconnexion).
      await db.activeDraft.delete('current').catch(() => undefined)
      return false
    }
    const saving = await db.activeDraft.get('saving').catch(() => undefined)
    if (saving?.clientId && draft.clientId && saving.clientId === draft.clientId) {
      // RS-P0-02 : app tuée entre « Terminer » et l'effacement du brouillon en cours ;
      // la séance est déjà en attente d'enregistrement, ne pas la reproposer.
      await db.activeDraft.delete('current').catch(() => undefined)
      return false
    }

    const alreadyLoaded = get().startedAt === draft.startedAt
    const missingLineKey = draft.exercises.some((exercise) => !exercise.lineKey)
    const exercises = ensureLineKeys(draft.exercises)
    if (missingLineKey) {
      await db.activeDraft.put({ ...draft, exercises })
    }
    const lastCompletedStep = resolveLastCompletedStep(
      exercises,
      draft.lastCompletedStep ?? null,
    )
    const { activeStepIndex } = syncWorkoutProgress(
      exercises,
      lastCompletedStep,
      lastCompletedStep,
    )

    set({
      title: draft.title,
      startedAt: draft.startedAt,
      sessionMode: normalizeSessionMode(draft.sessionMode),
      sessionLevel: draft.sessionLevel ?? 'planned',
      emom: draft.emom ? normalizeEmomState(draft.emom) : null,
      defaultRestSeconds: draft.defaultRestSeconds ?? 90,
      sourceTemplateId: draft.sourceTemplateId ?? null,
      sourceTemplateExerciseLineup: draft.sourceTemplateExerciseLineup ?? null,
      coachProgramId: draft.coachProgramId ?? null,
      programSessionId: draft.programSessionId ?? null,
      groupClassSessionId: draft.groupClassSessionId ?? null,
      coachPrescriptionId: draft.coachPrescriptionId ?? null,
      clientId: draft.clientId ?? createWorkoutClientId(),
      exercises,
      activeStepIndex,
      lastCompletedStep,
      ...IDLE_TIMER_STATE,
    })

    if (draft.emom?.emomEndsAt != null) {
      const secondsLeft = syncEmomSecondsLeft(draft.emom.emomEndsAt)
      set({
        emom: {
          ...normalizeEmomState(draft.emom),
          secondsLeftInMinute: secondsLeft,
        },
      })
    }
    return !alreadyLoaded
  },

  startWorkout: async (title, options) => {
    const startedAt = new Date().toISOString()
    const clientId = createWorkoutClientId()
    const { sessionMode, emom } = resolveStartWorkoutState(options)
    trackFunnelStep('workout_started')
    set({
      title,
      startedAt,
      sessionMode,
      sessionLevel: 'planned',
      emom,
      defaultRestSeconds: 90,
      sourceTemplateId: null,
      sourceTemplateExerciseLineup: null,
      coachProgramId: null,
      programSessionId: null,
      groupClassSessionId: null,
      coachPrescriptionId: null,
      clientId,
      exercises: [],
      activeStepIndex: 0,
      lastCompletedStep: null,
      ...IDLE_TIMER_STATE,
    })
    await persistDraft(get, {
      title,
      startedAt,
      sessionMode,
      emom,
      defaultRestSeconds: 90,
      sourceTemplateId: null,
      sourceTemplateExerciseLineup: null,
      coachProgramId: null,
      programSessionId: null,
      coachPrescriptionId: null,
      clientId,
      exercises: [],
      activeStepIndex: 0,
      lastCompletedStep: null,
    })
  },

  startWorkoutFromTemplate: async (
    title,
    exercises,
    defaultRestSeconds = 90,
    sourceTemplateId = null,
    options,
  ) => {
    const sessionLevel = options?.sessionLevel ?? 'planned'
    exercises = applyLevelToExercises(
      ensureLineKeys(exercises),
      'planned',
      sessionLevel,
      options?.sessionMode,
    )
    const startedAt = new Date().toISOString()
    const clientId = createWorkoutClientId()
    const { sessionMode, emom } = resolveStartWorkoutState(options)
    trackFunnelStep('workout_started')
    const coachProgramId = options?.coachProgramId ?? null
    const programSessionId = options?.programSessionId ?? null
    const { activeStepIndex, lastCompletedStep } = syncAfterExerciseStructureChange(exercises)
    const sourceTemplateExerciseLineup = sourceTemplateId
      ? snapshotExerciseLineup(exercises)
      : null

    set({
      title,
      startedAt,
      sessionMode,
      sessionLevel,
      emom,
      defaultRestSeconds,
      sourceTemplateId,
      sourceTemplateExerciseLineup,
      coachProgramId,
      programSessionId,
      groupClassSessionId: options?.groupClassSessionId ?? null,
      coachPrescriptionId: null,
      clientId,
      exercises,
      activeStepIndex,
      lastCompletedStep,
      ...IDLE_TIMER_STATE,
    })
    await persistDraft(get, {
      title,
      startedAt,
      sessionMode,
      emom,
      defaultRestSeconds,
      sourceTemplateId,
      sourceTemplateExerciseLineup,
      coachProgramId,
      programSessionId,
      coachPrescriptionId: null,
      clientId,
      exercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  startWorkoutFromPrescription: async (
    title,
    exercises,
    coachPrescriptionId,
    defaultRestSeconds = 90,
    options,
  ) => {
    const sessionLevel = options?.sessionLevel ?? 'planned'
    exercises = applyLevelToExercises(
      ensureLineKeys(exercises),
      'planned',
      sessionLevel,
      options?.sessionMode,
    )
    const startedAt = new Date().toISOString()
    const clientId = createWorkoutClientId()
    const { sessionMode, emom } = resolveStartWorkoutState(options)
    trackFunnelStep('workout_started')
    const { activeStepIndex, lastCompletedStep } =
      syncAfterExerciseStructureChange(exercises)

    set({
      title,
      startedAt,
      sessionMode,
      sessionLevel,
      emom,
      defaultRestSeconds,
      sourceTemplateId: null,
      sourceTemplateExerciseLineup: null,
      coachProgramId: null,
      programSessionId: null,
      groupClassSessionId: null,
      coachPrescriptionId,
      clientId,
      exercises,
      activeStepIndex,
      lastCompletedStep,
      ...IDLE_TIMER_STATE,
    })
    await persistDraft(get, {
      title,
      startedAt,
      sessionMode,
      emom,
      defaultRestSeconds,
      sourceTemplateId: null,
      sourceTemplateExerciseLineup: null,
      coachProgramId: null,
      programSessionId: null,
      coachPrescriptionId,
      clientId,
      exercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  addExercise: async (exercise) => {
    const lineEquipment =
      exercise.equipment ?? defaultLineEquipment({ ...exercise, equipment: null })
    notifyIfDuplicateInstance(get().exercises, exercise.id, lineEquipment)

    const defaultRestSeconds = get().defaultRestSeconds
    const isEmom = get().sessionMode === 'emom'
    const holdCapable =
      !isEmom &&
      isHoldCapableExercise({
        name: exercise.name,
        equipment: lineEquipment,
        tracking_mode: exercise.tracking_mode ?? null,
      })
    const nextExercises = [
      ...get().exercises,
      {
        lineKey: exercise.lineKey ?? createLineKey(),
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        exerciseNameFr: exercise.name_fr ?? null,
        muscleGroup: exercise.muscle_group ?? null,
        secondaryMuscleGroups: exercise.secondary_muscle_groups ?? [],
        equipment: lineEquipment,
        trackingMode: exercise.tracking_mode ?? null,
        supersetId: null,
        emomGroupId: null,
        targetReps: null,
        targetWeightKg: null,
        defaultRestSeconds,
        sets: isEmom
          ? []
          : [createEmptySet(0, defaultRestSeconds, { timed: holdCapable })],
      },
    ]
    const { activeStepIndex, lastCompletedStep } =
      syncAfterExerciseStructureChange(nextExercises)

    set({ exercises: nextExercises, activeStepIndex, lastCompletedStep })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: get().emom ?? undefined,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: nextExercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  removeExercise: async (exerciseIndex) => {
    const nextExercises = cleanupExercisesAfterRemoval(
      get().sessionMode,
      get().exercises.filter((_, index) => index !== exerciseIndex),
    )
    const { activeStepIndex, lastCompletedStep } =
      syncAfterExerciseStructureChange(nextExercises)

    set({ exercises: nextExercises, activeStepIndex, lastCompletedStep })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: nextExercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },



  setExerciseEquipment: async (exerciseIndex, equipment, catalog) => {
    const current = get().exercises[exerciseIndex]
    const normalized = normalizeInstanceEquipment(equipment)
    if (
      !current ||
      (normalizeInstanceEquipment(current.equipment) === normalized &&
        (!catalog || catalog.id === current.exerciseId))
    ) {
      return
    }

    const nextId = catalog?.id ?? current.exerciseId
    notifyIfDuplicateInstance(get().exercises, nextId, normalized, exerciseIndex)

    const nextExercises = get().exercises.map((entry, index) =>
      index === exerciseIndex
        ? setActiveExerciseEquipment(entry, normalized, catalog)
        : entry,
    )
    const { activeStepIndex, lastCompletedStep } =
      syncAfterExerciseStructureChange(nextExercises)

    set({ exercises: nextExercises, activeStepIndex, lastCompletedStep })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: nextExercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  setExerciseTrackingMode: async (exerciseIndex, trackingMode) => {
    const current = get().exercises[exerciseIndex]
    if (!current || (current.trackingMode ?? 'auto') === trackingMode) {
      return
    }

    const nextExercises = get().exercises.map((entry, index) =>
      index === exerciseIndex
        ? setActiveExerciseTrackingMode(entry, trackingMode)
        : entry,
    )

    set({ exercises: nextExercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: get().emom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: nextExercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  replaceExercise: async (exerciseIndex, exercise) => {
    const current = get().exercises[exerciseIndex]
    if (!current) {
      return
    }

    const lineEquipment =
      exercise.equipment ?? defaultLineEquipment({ ...exercise, equipment: null })
    if (current.exerciseId === exercise.id && current.equipment === lineEquipment) {
      return
    }

    notifyIfDuplicateInstance(get().exercises, exercise.id, lineEquipment, exerciseIndex)

    // Séance coach : on garde la trace de l'exercice prévu (le modèle coach n'est pas touché).
    const isCoachSession = Boolean(get().programSessionId)
    const nextExercises = get().exercises.map((entry, index) => {
      if (index !== exerciseIndex) return entry
      const replaced = replaceActiveExercise(entry, { ...exercise, id: exercise.id, equipment: lineEquipment })
      if (!isCoachSession) return replaced
      const prescribedExerciseId = entry.prescribedExerciseId ?? entry.exerciseId
      return {
        ...replaced,
        prescribedExerciseId: prescribedExerciseId === exercise.id ? null : prescribedExerciseId,
      }
    })
    const { activeStepIndex, lastCompletedStep } =
      syncAfterExerciseStructureChange(nextExercises)

    set({ exercises: nextExercises, activeStepIndex, lastCompletedStep })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: nextExercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  setExerciseDeviationReason: async (exerciseIndex, reason) => {
    const nextExercises = get().exercises.map((entry, index) =>
      index === exerciseIndex ? { ...entry, deviationReason: reason } : entry,
    )
    set({ exercises: nextExercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: nextExercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  reorderExercises: async (fromIndex, toIndex) => {
    const exercises = [...get().exercises]
    const [moved] = exercises.splice(fromIndex, 1)
    if (!moved) {
      return
    }
    exercises.splice(toIndex, 0, moved)

    const compacted = compactExercisesAfterStructureChange(get().sessionMode, exercises)
    const { activeStepIndex, lastCompletedStep } =
      syncAfterExerciseStructureChange(compacted)

    set({ exercises: compacted, activeStepIndex, lastCompletedStep })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: compacted,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  applyExerciseRemap: async (remap) => {
    const current = {
      exercises: get().exercises,
      sourceTemplateExerciseLineup: get().sourceTemplateExerciseLineup,
    }
    const next = remap(current)
    if (next === current || !get().startedAt) {
      return false
    }
    set({
      exercises: next.exercises,
      sourceTemplateExerciseLineup: next.sourceTemplateExerciseLineup,
    })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: next.exercises,
      sourceTemplateExerciseLineup: next.sourceTemplateExerciseLineup,
      sessionMode: get().sessionMode,
      emom: get().emom,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
    return true
  },

  updateExerciseDefaultRest: async (exerciseIndex, restSeconds) => {
    const normalized = Math.max(0, restSeconds)
    const exercises = get().exercises.map((exercise, index) => {
      if (index !== exerciseIndex) {
        return exercise
      }

      return {
        ...exercise,
        defaultRestSeconds: normalized,
        sets: exercise.sets.map((set) => ({
          ...set,
          restSeconds: normalized,
        })),
      }
    })

    set({ exercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  applySupersetMembership: async (anchorIndex, partnerIndices) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const exercises = mergeSupersetMembership(
      get().exercises,
      anchorIndex,
      partnerIndices,
    )
    const { activeStepIndex, lastCompletedStep } = syncAfterExerciseStructureChange(exercises)

    set({ exercises, activeStepIndex, lastCompletedStep })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  removeFromSuperset: async (exerciseIndex) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const exercises = removeExerciseFromSuperset(get().exercises, exerciseIndex)
    const { activeStepIndex, lastCompletedStep } = syncAfterExerciseStructureChange(exercises)

    set({ exercises, activeStepIndex, lastCompletedStep })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  applyEmomGroupMembership: async (anchorIndex, partnerIndices) => {
    if (get().sessionMode !== 'emom') {
      return
    }

    const exercises = mergeEmomGroupMembership(
      get().exercises,
      anchorIndex,
      partnerIndices,
    )

    set({ exercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: get().emom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  removeFromEmomGroup: async (exerciseIndex) => {
    if (get().sessionMode !== 'emom') {
      return
    }

    const exercises = removeExerciseFromEmomGroup(get().exercises, exerciseIndex)

    set({ exercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: get().emom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  updateExerciseTargetReps: async (exerciseIndex, targetReps) => {
    if (get().sessionMode !== 'emom') {
      return
    }

    const exercises = get().exercises.map((exercise, index) =>
      index === exerciseIndex ? { ...exercise, targetReps } : exercise,
    )

    set({ exercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: get().emom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  updateExerciseTargetWeight: async (exerciseIndex, targetWeightKg) => {
    if (get().sessionMode !== 'emom') {
      return
    }

    const exercises = get().exercises.map((exercise, index) =>
      index === exerciseIndex ? { ...exercise, targetWeightKg } : exercise,
    )

    set({ exercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: get().emom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  applySessionLevel: async (level) => {
    const { exercises: current, sessionLevel, sessionMode, emom } = get()
    if (level === sessionLevel) return
    // EMOM : les minutes déjà faites relisent la cible de l'exercice, on ne la change plus.
    if (sessionMode === 'emom' && Object.keys(emom?.minuteLogs ?? {}).length > 0) return

    const exercises = applyLevelToExercises(current, sessionLevel, level, sessionMode)
    const { activeStepIndex, lastCompletedStep } = syncAfterExerciseStructureChange(exercises)
    set({ sessionLevel: level, exercises, activeStepIndex, lastCompletedStep, ...clearHoldTimerState() })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  updatePlannedSet: async (exerciseIndex, setIndex, patch) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const exercises = get().exercises.map((exercise, index) => {
      if (index !== exerciseIndex) {
        return exercise
      }

      return {
        ...exercise,
        sets: exercise.sets.map((set) =>
          set.setIndex === setIndex ? { ...set, ...patch } : set,
        ),
      }
    })

    set({ exercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  addPlannedSet: async (exerciseIndex) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const exercises = get().exercises.map((exercise, index) => {
      if (index !== exerciseIndex) {
        return exercise
      }

      const nextIndex = exercise.sets.length
      const inherited = exercise.sets.at(-1)

      return {
        ...exercise,
        sets: [
          ...exercise.sets,
          {
            setIndex: nextIndex,
            setType: inherited?.setType ?? 'normal',
            weightKg: inherited?.weightKg ?? null,
            reps: inherited?.reps ?? null,
            durationSeconds: inherited?.durationSeconds ?? null,
            restSeconds: inherited?.restSeconds ?? exercise.defaultRestSeconds ?? get().defaultRestSeconds,
            ...(inherited?.adjustedLevel ? { adjustedLevel: inherited.adjustedLevel } : {}),
            completedAt: null,
          },
        ],
      }
    })

    set({ exercises })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  generateWarmupForExercise: async (exerciseIndex) => {
    if (get().sessionMode === 'emom') {
      return 'unavailable'
    }

    const exercise = get().exercises[exerciseIndex]
    if (
      !exercise ||
      !isWarmupGeneratorEligible({
        name: exercise.exerciseName,
        equipment: exercise.equipment ?? null,
        tracking_mode: exercise.trackingMode,
      })
    ) {
      return 'unavailable'
    }

    const result = insertGeneratedWarmups(exercise.sets, {
      equipment: exercise.equipment ?? null,
      restSeconds: exercise.defaultRestSeconds ?? get().defaultRestSeconds,
    })
    if (result.status !== 'ok') {
      return result.status
    }

    await applyExerciseSetsChange(get, set, exerciseIndex, result.sets)
    return 'ok'
  },

  removePlannedSet: async (exerciseIndex, setIndex) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const exercise = get().exercises[exerciseIndex]
    if (!exercise || exercise.sets.length <= 1) {
      return
    }

    const nextSets = exercise.sets.filter((set) => set.setIndex !== setIndex)
    await applyExerciseSetsChange(get, set, exerciseIndex, nextSets)
  },

  reorderPlannedSets: async (exerciseIndex, fromIndex, toIndex) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const exercise = get().exercises[exerciseIndex]
    if (!exercise || fromIndex === toIndex) {
      return
    }

    const sets = [...exercise.sets]
    const [moved] = sets.splice(fromIndex, 1)
    if (!moved) {
      return
    }

    sets.splice(toIndex, 0, moved)
    await applyExerciseSetsChange(get, set, exerciseIndex, sets)
  },

  goToStep: (stepIndex) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const steps = buildCircuitSteps(get().exercises)
    if (stepIndex < 0 || stepIndex >= steps.length) {
      return
    }

    set({ activeStepIndex: stepIndex, ...clearRestTimerState() })
    void persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: get().exercises,
      activeStepIndex: stepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  completeCurrentStep: async (values) => {
    const step = get().getCurrentStep()
    if (!step) {
      return
    }

    await get().completeStep(step.exerciseIndex, step.setIndex, values)
  },

  completeStep: async (exerciseIndex, setIndex, values) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const fromNotification = values?.completedAt != null
    if (get().isHolding && !fromNotification) {
      return
    }

    const targetSet = get().exercises[exerciseIndex]?.sets[setIndex]
    if (!targetSet || targetSet.completedAt) {
      return
    }

    if (fromNotification) {
      // Le maintien s'est terminé dans la notification.
      if (get().isHolding) set(clearHoldTimerState())
    } else {
      void warmUpRestTimerAudio()
    }

    const now = values?.completedAt ?? new Date().toISOString()
    const exercises = get().exercises.map((exercise, index) => {
      if (index !== exerciseIndex) {
        return exercise
      }

      const completedSets = exercise.sets.map((set) => {
        if (set.setIndex !== setIndex) {
          return set
        }

        return {
          ...set,
          weightKg: values?.weightKg !== undefined ? values.weightKg : set.weightKg,
          reps: values?.reps !== undefined ? values.reps : set.reps,
          rpe: values?.rpe !== undefined ? values.rpe : set.rpe,
          durationSeconds:
            values?.durationSeconds !== undefined
              ? values.durationSeconds
              : set.durationSeconds,
          setType: values?.setType ?? set.setType,
          completedAt: now,
        }
      })

      return {
        ...exercise,
        // Séries suivantes vides : charge et reps de celle-ci, prêtes à valider.
        sets: prefillFollowingSets(completedSets, setIndex),
      }
    })

    const steps = buildCircuitSteps(exercises)
    const completedStep = { exerciseIndex, setIndex }
    const lastCompletedStep = completedStep
    const completedStepIndex = steps.findIndex(
      (step) => step.exerciseIndex === exerciseIndex && step.setIndex === setIndex,
    )
    const nextStepIndex = findNextStepIndexAfter(steps, exercises, completedStep)
    const nextStep = nextStepIndex != null ? steps[nextStepIndex] ?? null : null
    const restSeconds = getStepRestSeconds(
      exercises,
      completedStep,
      nextStep,
      get().defaultRestSeconds,
    )

    let activeStepIndex = nextStepIndex ?? Math.max(steps.length - 1, 0)

    if (nextStepIndex == null || isWorkoutComplete(steps, exercises, lastCompletedStep)) {
      activeStepIndex = Math.max(steps.length - 1, 0)
      set({
        exercises,
        lastCompletedStep,
        activeStepIndex,
        ...clearRestTimerState(),
      })
    } else if (restSeconds > 0) {
      activeStepIndex =
        completedStepIndex >= 0 ? completedStepIndex : get().activeStepIndex
      set({
        exercises,
        lastCompletedStep,
        activeStepIndex,
        ...createRestTimerState(restSeconds, Date.parse(now)),
      })
    } else {
      set({
        exercises,
        lastCompletedStep,
        activeStepIndex,
        ...clearRestTimerState(),
      })
    }

    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  uncompleteStep: async (exerciseIndex, setIndex) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const targetSet = get().exercises[exerciseIndex]?.sets[setIndex]
    if (!targetSet?.completedAt) {
      const holding = get().holdingStep
      if (
        get().isHolding &&
        holding?.exerciseIndex === exerciseIndex &&
        holding?.setIndex === setIndex
      ) {
        set(clearHoldTimerState())
      }
      return
    }

    const exercises = get().exercises.map((exercise, index) => {
      if (index !== exerciseIndex) {
        return exercise
      }

      return {
        ...exercise,
        sets: exercise.sets.map((set) =>
          set.setIndex === setIndex ? { ...set, completedAt: null } : set,
        ),
      }
    })

    const lastCompletedStep = findLastCompletedStep(exercises)
    const { activeStepIndex } = syncWorkoutProgress(exercises, null, lastCompletedStep)

    set({
      exercises,
      lastCompletedStep,
      activeStepIndex,
      ...IDLE_TIMER_STATE,
    })

    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises,
      activeStepIndex,
      lastCompletedStep,
    })
  },

  startRest: (seconds) => {
    if (get().sessionMode === 'emom') {
      return
    }

    set(createRestTimerState(seconds))
  },

  adjustRest: (deltaSeconds) => {
    if (get().sessionMode === 'emom') {
      return
    }

    const state = get()
    if (!state.isResting) {
      return
    }

    const target = Math.max(0, state.restTargetSeconds + deltaSeconds)
    const endsAt = (state.restEndsAt ?? Date.now()) + deltaSeconds * 1_000
    const left = syncRestSecondsLeft(endsAt)

    set({
      restSecondsLeft: left,
      restTargetSeconds: target,
      restEndsAt: endsAt,
    })
  },

  tickRest: () => {
    if (get().sessionMode === 'emom') {
      return
    }

    const state = get()
    if (!state.isResting) {
      return
    }

    const left = syncRestSecondsLeft(state.restEndsAt)
    if (left <= 0) {
      advanceAfterRest(get, set, { naturalEnd: true })
      return
    }

    if (left !== state.restSecondsLeft) {
      set({ restSecondsLeft: left })
    }
  },

  skipRest: (options) => {
    if (get().sessionMode === 'emom') {
      return
    }

    if (!get().isResting) {
      return
    }

    advanceAfterRest(get, set, { silent: options?.silent })
  },

  startHold: (exerciseIndex, setIndex, options) => {
    if (get().sessionMode === 'emom') {
      return
    }

    if (get().isResting || get().isHolding) {
      return
    }

    const exercise = get().exercises[exerciseIndex]
    const targetSet = exercise?.sets[setIndex]
    if (!exercise || !targetSet || targetSet.completedAt) {
      return
    }

    if (
      !isHoldCapableExercise({
        name: exercise.exerciseName,
        equipment: exercise.equipment ?? null,
        tracking_mode: exercise.trackingMode,
      })
    ) {
      return
    }

    void warmUpRestTimerAudio()

    set(
      createHoldTimerState(
        targetSet.durationSeconds ?? DEFAULT_HOLD_SECONDS,
        { exerciseIndex, setIndex },
        options?.startedAtMs,
      ),
    )
  },

  stopHold: async () => {
    if (get().sessionMode === 'emom') {
      return
    }

    const holdingStep = get().holdingStep
    if (!get().isHolding || !holdingStep) {
      return
    }

    const elapsed = Math.max(
      1,
      get().holdTargetSeconds - syncHoldSecondsLeft(get().holdEndsAt),
    )
    const { exerciseIndex, setIndex } = holdingStep

    set(clearHoldTimerState())

    await get().completeStep(exerciseIndex, setIndex, {
      durationSeconds: elapsed,
    })
  },

  tickHold: () => {
    if (get().sessionMode === 'emom') {
      return
    }

    const state = get()
    if (!state.isHolding || !state.holdingStep) {
      return
    }

    const left = syncHoldSecondsLeft(state.holdEndsAt)
    if (left <= 0) {
      void playRestCompleteBeep()
      const { exerciseIndex, setIndex } = state.holdingStep
      const target = state.holdTargetSeconds

      set(clearHoldTimerState())

      void get().completeStep(exerciseIndex, setIndex, {
        durationSeconds: target,
      })
      return
    }

    if (left !== state.holdSecondsLeft) {
      set({ holdSecondsLeft: left })
    }
  },

  tickEmom: () => {
    const emom = get().emom
    if (get().sessionMode !== 'emom' || !emom) {
      return
    }

    const { state: nextEmom, events } = tickEmomState(emom)
    if (nextEmom === emom && events.length === 0) {
      return
    }

    if (events.length > 0) {
      void handleEmomTickEvents(events)
    }

    set({ emom: nextEmom })
    void persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: nextEmom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: get().exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  logEmomMinute: async (minuteIndex) => {
    const emom = get().emom
    if (get().sessionMode !== 'emom' || !emom) {
      return
    }

    const targetMinute = minuteIndex ?? emom.currentMinuteIndex
    const nextEmom = logEmomMinuteState(emom, targetMinute, new Date().toISOString())

    set({ emom: nextEmom })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: nextEmom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: get().exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  skipEmomMinute: async () => {
    const emom = get().emom
    if (get().sessionMode !== 'emom' || !emom) {
      return
    }

    const { state: nextEmom, events } = skipToNextMinuteState(emom)
    if (events.length > 0) {
      void handleEmomTickEvents(events)
    }

    set({ emom: nextEmom })
    await persistDraft(get, {
      title: get().title,
      startedAt: get().startedAt,
      sessionMode: get().sessionMode,
      emom: nextEmom,
      defaultRestSeconds: get().defaultRestSeconds,
      exercises: get().exercises,
      activeStepIndex: get().activeStepIndex,
      lastCompletedStep: get().lastCompletedStep,
    })
  },

  finishWorkout: async (options) => {
    const {
      title,
      startedAt,
      sessionMode,
      sessionLevel,
      emom,
      exercises,
      defaultRestSeconds,
      sourceTemplateId,
      sourceTemplateExerciseLineup,
      coachProgramId,
      programSessionId,
      groupClassSessionId,
      coachPrescriptionId,
      clientId,
    } = get()
    if (!startedAt) {
      return null
    }

    const draft: ActiveWorkoutDraft = {
      id: 'saving',
      status: 'saving',
      endedAt: clampWorkoutEndedAt(startedAt, options?.endedAt ?? new Date().toISOString()),
      clientId: clientId ?? createWorkoutClientId(),
      ...(draftOwnerUserId ? { userId: draftOwnerUserId } : {}),
      title,
      startedAt,
      sessionMode,
      sessionLevel,
      emom: emom ?? undefined,
      defaultRestSeconds,
      sourceTemplateId,
      sourceTemplateExerciseLineup,
      coachProgramId,
      programSessionId,
      groupClassSessionId,
      coachPrescriptionId,
      exercises,
    }

    // Remise à zéro synchrone avant tout `await` : un double appui sur « Terminer »
    // relit `startedAt === null` et renvoie `null` au lieu d'enregistrer deux fois.
    set({
      title: '',
      startedAt: null,
      sessionMode: DEFAULT_SESSION_MODE,
      sessionLevel: 'planned',
      emom: null,
      defaultRestSeconds: 90,
      sourceTemplateId: null,
      sourceTemplateExerciseLineup: null,
      coachProgramId: null,
      programSessionId: null,
      groupClassSessionId: null,
      coachPrescriptionId: null,
      clientId: null,
      exercises: [],
      activeStepIndex: 0,
      lastCompletedStep: null,
      ...IDLE_TIMER_STATE,
    })
    // RS-P0-02 : la séance terminée est conservée sous « saving » jusqu'à ce que
    // l'enregistrement (ou la mise en file) soit confirmé ; si l'écriture échoue,
    // le brouillon « current » est gardé pour ne rien perdre.
    try {
      await db.activeDraft.put(draft)
      await db.activeDraft.delete('current')
    } catch {
      // IndexedDB indisponible : l'enregistrement en ligne reste tenté par l'appelant.
    }

    return draft
  },

  cancelWorkout: async () => {
    set({
      title: '',
      startedAt: null,
      sessionMode: DEFAULT_SESSION_MODE,
      sessionLevel: 'planned',
      emom: null,
      defaultRestSeconds: 90,
      sourceTemplateId: null,
      sourceTemplateExerciseLineup: null,
      coachProgramId: null,
      programSessionId: null,
      groupClassSessionId: null,
      coachPrescriptionId: null,
      clientId: null,
      exercises: [],
      activeStepIndex: 0,
      lastCompletedStep: null,
      ...IDLE_TIMER_STATE,
    })
    await db.activeDraft.delete('current')
  },
}))
