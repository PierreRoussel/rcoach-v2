import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { ArrowLeft, ChevronUp, ListOrdered, Smartphone, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useShallow } from 'zustand/react/shallow'

import { AdjustSessionSheet, type AdjustPreview } from '@/components/cycle/AdjustSessionSheet'
import { ExerciseInstanceEditSheet } from '@/components/workout/ExerciseInstanceEditSheet'
import { ActiveWorkoutCircuit } from '@/components/workout/ActiveWorkoutCircuit'
import { ActiveWorkoutEmomView } from '@/components/workout/ActiveWorkoutEmomView'
import { ActiveWorkoutFinishFab } from '@/components/workout/ActiveWorkoutFinishFab'
import { ActiveWorkoutHoldTimerOverlay } from '@/components/workout/ActiveWorkoutHoldTimerOverlay'
import { ActiveWorkoutRestTimerOverlay } from '@/components/workout/ActiveWorkoutRestTimerOverlay'
import { ActiveWorkoutSummaryTile } from '@/components/workout/ActiveWorkoutSummaryTile'
import { ActiveWorkoutTimerDrivers } from '@/components/workout/ActiveWorkoutTimerDrivers'
import { SetAnnouncer } from '@/components/workout/SetAnnouncer'
import { SessionMenu } from '@/components/workout/SessionMenu'
import { canSpeak, readVoiceEnabled, saveVoiceEnabled } from '@/lib/workout/voice'
import { readSessionView, saveSessionView, type SessionView } from '@/lib/workout/session-view'
import { ExercisePicker } from '@/components/workout/ExercisePicker'
import { StartWorkoutForm } from '@/components/workout/StartWorkoutForm'
import { useApplyExercisePickerNavigationState } from '@/hooks/useApplyExercisePickerNavigationState'
import { useExercisePickerConsumer } from '@/hooks/useExercisePickerConsumer'
import { useAllExercises } from '@/hooks/useExercises'
import { trackFunnelStep } from '@/lib/analytics/funnel'
import {
  exerciseInstanceKey,
  resolveCatalogExerciseForEquipment,
} from '@/lib/workout/exercise-instance-key'
import { lineKeyOf } from '@/lib/workout/line-key'
import { toast } from 'sonner'
import type { ReplaceExerciseSelection } from '@/lib/workout/replace-exercise'
import { DeviationReasonDialog } from '@/components/workout/DeviationReasonDialog'
import { UpdateTemplateFromWorkoutDialog } from '@/components/workout/UpdateTemplateFromWorkoutDialog'
import { WorkoutRecapScreen } from '@/components/workout/recap/WorkoutRecapScreen'
import { WorkoutShareDialog } from '@/components/workout/WorkoutShareDialog'
import { FeedPublishDrawer } from '@/components/social/feed/FeedPublishDrawer'
import { useMyFeedPostId } from '@/hooks/useFeed'
import { fetchRecentWorkoutHeartRates, saveWorkoutHeartRate } from '@/hooks/useWorkoutRecap'
import {
  detectWorkoutPersonalRecords,
  type PersonalRecordHit,
} from '@/lib/stats/personal-records'
import { fetchRecordHistory } from '@/lib/workout/record-history'
import type { WorkoutSummary } from '@/lib/graphql/operations'
import { draftToRecapInput, historyToRecapInputs } from '@/lib/workout/recap-input'
import { buildRecapModel, type RecapModel } from '@/lib/workout/recap-metrics'
import { buildPreviewRecapModel } from '@/lib/workout/recap-preview-fixture'
import { WorkoutCelebrationOverlay } from '@/components/workout/WorkoutCelebrationOverlay'
import { BadgeUnlockOverlay } from '@/components/gamification/BadgeUnlockOverlay'
import { OverloadTeaserOverlay } from '@/components/subscription/OverloadTeaserOverlay'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { FormMessage } from '@/components/ui/form'
import { PageHeader, Pill, TipCard } from '@/design-system'
import { useLastTemplateSetHistory } from '@/hooks/useLastTemplateSetHistory'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useMaxHeartRate } from '@/hooks/useHeartRateSettings'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { lastCompletedSetAt, suggestedEndForLongWorkout } from '@/lib/workout/workout-end-time'
import { useCurrentWeightKg } from '@/hooks/useWeightGoal'
import { useMyProfile } from '@/hooks/useProfile'
import { useSubscriptionSummary } from '@/hooks/useSubscription'
import { useMyWorkouts, useWorkoutStreakDates } from '@/hooks/useWorkouts'
import { useScheduledSessions } from '@/hooks/useScheduledSessions'
import { useWearWorkoutSync } from '@/hooks/useWearWorkoutSync'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  templateToDraft,
  useSaveWorkoutTemplate,
  useWorkoutTemplate,
} from '@/hooks/useWorkoutTemplates'
import { Capacitor } from '@capacitor/core'
import {
  bestEstimatedOneRepMaxByExercise,
  buildPercent1rmPrefillPatches,
} from '@/lib/workout/set-prescription'
import { saveFinishedDraft } from '@/lib/workout/finished-draft-sync'
import { useSyncMyBadges } from '@/hooks/useBadges'
import type { BadgeDefinition } from '@/lib/gamification/badges'
import { pushWorkoutSession } from '@/lib/health/push-workout-session'
import { readHeartRateSummary } from '@/lib/health/read-heart-rate-summary'
import { useAuth } from '@/lib/nhost/AuthProvider'
import {
  computeDraftVolume,
  draftToWorkoutSummary,
  estimateWorkoutCalories,
} from '@/lib/stats/workout-metrics'
import { computeWorkoutBodyIntensities } from '@/lib/stats/exercise-body-intensities'
import {
  buildCircuitSteps,
  countCompletedSets,
  countPlannedSets,
  findNextStepIndexAfter,
  getStepExerciseDisplayName,
  getValidatedExercisesForSync,
  isWorkoutComplete,
} from '@/lib/workout/workout-circuit'
import {
  buildEmomSlots,
  getEmomExercisesForSync,
  getSlotExerciseIndices,
  getSlotForMinute,
  isEmomComplete,
} from '@/lib/workout/emom-circuit'
import {
  applyOverloadToWorkingSets,
  isWorkingSet,
} from '@/lib/workout/progressive-overload'
import { WARMUP_RESULT_MESSAGES } from '@/lib/workout/warmup-sets'
import {
  getFreeOverloadAdviceState,
  markFreeOverloadAdviceUsed,
  resolveDailyOverloadExerciseId,
} from '@/lib/subscription/overload-advice-quota'
import { buildExerciseSetHistoryFromWorkouts } from '@/lib/workout/template-set-history'
import { activeExercisesHaveCoachTargetRpe } from '@/lib/coach/prescription-overlay'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { useScreenWakeLock } from '@/hooks/useScreenWakeLock'
import { useDismissibleTip } from '@/hooks/useDismissibleTip'
import { describeFinishConfirmation } from '@/lib/workout/finish-confirmation'
import {
  buildWorkoutCelebrations,
  type WorkoutCelebrationItem,
} from '@/lib/workout/workout-celebration'
import { activeExercisesToTemplateDrafts } from '@/lib/workout/active-to-template'
import { adjustmentLevelOfDraft } from '@/lib/workout/session-level'
import {
  snapshotExerciseLineup,
  snapshotFromTemplateDrafts,
  templateLineupChanged,
  type TemplateExerciseLineSnapshot,
} from '@/lib/workout/template-lineup'
import { describeActionError } from '@/lib/ui/query-error'

const PREVIEW_FEED_WORKOUT_ID = '00000000-0000-4000-8000-000000000000'

const loadSimpleWorkoutView = () => import('@/components/workout/simple/SimpleWorkoutView')
const loadSimpleEmomView = () => import('@/components/workout/simple/SimpleEmomView')
const SimpleWorkoutView = lazy(() => loadSimpleWorkoutView().then((module) => ({ default: module.SimpleWorkoutView })))
const SimpleEmomView = lazy(() => loadSimpleEmomView().then((module) => ({ default: module.SimpleEmomView })))

export const Route = createFileRoute('/app/workout/active')({
  validateSearch: (search: Record<string, unknown>) => {
    const result: {
      templateId?: string
      previewWorkoutCelebration?: 'planned' | 'weekly_streak'
      previewWeeklyStreak?: number
      previewRecap?: 'wear' | 'nowear'
    } = {}

    if (typeof search.templateId === 'string' && search.templateId.trim()) {
      result.templateId = search.templateId.trim()
    }

    if (search.previewWorkoutCelebration === 'planned') {
      result.previewWorkoutCelebration = 'planned'
    } else if (search.previewWorkoutCelebration === 'weekly_streak') {
      result.previewWorkoutCelebration = 'weekly_streak'
    }

    if (search.previewRecap === 'wear' || search.previewRecap === 'nowear') {
      result.previewRecap = search.previewRecap
    }

    if (typeof search.previewWeeklyStreak === 'string') {
      const streak = Number.parseInt(search.previewWeeklyStreak, 10)
      if (Number.isFinite(streak) && streak >= 1) {
        result.previewWeeklyStreak = streak
      }
    } else if (typeof search.previewWeeklyStreak === 'number' && search.previewWeeklyStreak >= 1) {
      result.previewWeeklyStreak = search.previewWeeklyStreak
    }

    return result
  },
  component: ActiveWorkoutPage,
})

function ActiveWorkoutPage() {
  const {
    templateId: initialTemplateId,
    previewWorkoutCelebration,
    previewWeeklyStreak,
    previewRecap,
  } = Route.useSearch()
  const { nhost, user } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const { data: profile } = useMyProfile()
  const { isPremium } = useSubscriptionSummary()
  const bodyWeightKg = useCurrentWeightKg()
  const maxHeartRate = useMaxHeartRate()
  const { data: allWorkouts } = useMyWorkouts()
  const { data: streakWorkouts = [] } = useWorkoutStreakDates()
  const { data: scheduledResult } = useScheduledSessions()
  const scheduledSessions = scheduledResult?.sessions ?? []
  const {
    title,
    startedAt,
    sessionMode,
    emom,
    sourceTemplateId,
    sourceTemplateExerciseLineup,
    exercises: activeExercises,
    lastCompletedStep,
    hydrate,
    addExercise,
    removeExercise,
    replaceExercise,
    setExerciseEquipment,
    setExerciseTrackingMode,
    reorderExercises,
    updateExerciseDefaultRest,
    applySupersetMembership,
    removeFromSuperset,
    updatePlannedSet,
    addPlannedSet,
    generateWarmupForExercise,
    removePlannedSet,
    reorderPlannedSets,
    completeStep,
    uncompleteStep,
    goToStep,
    finishWorkout,
    cancelWorkout,
  } = useActiveWorkoutStore(
    useShallow((state) => ({
      title: state.title,
      startedAt: state.startedAt,
      sessionMode: state.sessionMode,
      emom: state.emom,
      sourceTemplateId: state.sourceTemplateId,
      sourceTemplateExerciseLineup: state.sourceTemplateExerciseLineup,
      coachPrescriptionId: state.coachPrescriptionId,
      exercises: state.exercises,
      lastCompletedStep: state.lastCompletedStep,
      hydrate: state.hydrate,
      addExercise: state.addExercise,
      removeExercise: state.removeExercise,
      replaceExercise: state.replaceExercise,
      setExerciseEquipment: state.setExerciseEquipment,
      setExerciseTrackingMode: state.setExerciseTrackingMode,
      reorderExercises: state.reorderExercises,
      updateExerciseDefaultRest: state.updateExerciseDefaultRest,
      applySupersetMembership: state.applySupersetMembership,
      removeFromSuperset: state.removeFromSuperset,
      updatePlannedSet: state.updatePlannedSet,
      addPlannedSet: state.addPlannedSet,
      generateWarmupForExercise: state.generateWarmupForExercise,
      removePlannedSet: state.removePlannedSet,
      reorderPlannedSets: state.reorderPlannedSets,
      completeStep: state.completeStep,
      uncompleteStep: state.uncompleteStep,
      goToStep: state.goToStep,
      finishWorkout: state.finishWorkout,
      cancelWorkout: state.cancelWorkout,
    })),
  )
  const oneRmByInstance = useMemo(
    () => bestEstimatedOneRepMaxByExercise(allWorkouts),
    [allWorkouts],
  )

  // %1RM du modèle + 1RM estimé connu → charge suggérée sur les séries vides
  // (une seule fois par série : un champ vidé volontairement n'est pas re-rempli).
  const percentPrefillDone = useRef<{ session: string | null; keys: Set<string> }>({
    session: null,
    keys: new Set(),
  })
  useEffect(() => {
    if (sessionMode === 'emom' || oneRmByInstance.size === 0) {
      return
    }
    const sessionKey = startedAt ? String(startedAt) : null
    if (percentPrefillDone.current.session !== sessionKey) {
      percentPrefillDone.current = { session: sessionKey, keys: new Set() }
    }
    const done = percentPrefillDone.current.keys
    for (const patch of buildPercent1rmPrefillPatches(activeExercises, oneRmByInstance)) {
      const line = activeExercises[patch.exerciseIndex]
      const key = `${line ? lineKeyOf(line, patch.exerciseIndex) : patch.exerciseIndex}:${patch.setIndex}`
      if (done.has(key)) continue
      done.add(key)
      void updatePlannedSet(patch.exerciseIndex, patch.setIndex, {
        weightKg: patch.weightKg,
      })
    }
  }, [activeExercises, oneRmByInstance, sessionMode, startedAt, updatePlannedSet])

  // Une cible RPE (coach ou modèle) affiche la colonne RPE même si le profil l'a masquée.
  const rpeEnabled =
    (profile?.rpe_enabled ?? false) ||
    activeExercisesHaveCoachTargetRpe(activeExercises)

  const setExerciseDeviationReason = useActiveWorkoutStore(
    (state) => state.setExerciseDeviationReason,
  )
  const [reasonExerciseIndex, setReasonExerciseIndex] = useState<number | null>(null)

  /** Séance coach : après un remplacement, on demande la raison (le coach la verra). */
  async function replaceExerciseWithReason(
    index: number,
    exercise: Parameters<typeof replaceExercise>[1],
  ) {
    await replaceExercise(index, exercise)
    const line = useActiveWorkoutStore.getState().exercises[index]
    if (useActiveWorkoutStore.getState().programSessionId && line?.prescribedExerciseId) {
      setReasonExerciseIndex(index)
    }
  }

  useApplyExercisePickerNavigationState()

  useExercisePickerConsumer({
    onAdd: (exercise) => addExercise(exercise),
    onReplace: (index, exercise) => replaceExerciseWithReason(index, exercise),
  })

  const startHold = useActiveWorkoutStore((state) => state.startHold)
  const isResting = useActiveWorkoutStore((state) => state.isResting)
  const isHolding = useActiveWorkoutStore((state) => state.isHolding)
  // Écran allumé pendant la séance (repos compris) : pas de déverrouillage entre deux séries.
  useScreenWakeLock(Boolean(startedAt))
  const simpleTip = useDismissibleTip('workout-simple-view')
  const reorderTip = useDismissibleTip('workout-reorder-set-options')

  const exerciseLocale = useExerciseLocale()

  const currentExerciseLabel = useMemo(() => {
    const steps = buildCircuitSteps(activeExercises)
    const nextIndex = findNextStepIndexAfter(
      steps,
      activeExercises,
      lastCompletedStep,
    )
    const currentStep = nextIndex != null ? steps[nextIndex] ?? null : null

    return getStepExerciseDisplayName(activeExercises, currentStep, exerciseLocale)
  }, [activeExercises, lastCompletedStep, exerciseLocale])

  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const saveInFlightRef = useRef(false)
  const [instanceEditIndex, setInstanceEditIndex] = useState<number | null>(null)
  const { data: exerciseCatalog = [] } = useAllExercises()
  const [recapOpen, setRecapOpen] = useState(false)
  const [savedOffline, setSavedOffline] = useState(false)
  const [recapData, setRecapData] = useState<{
    model: RecapModel
    records: PersonalRecordHit[]
    shareWorkout: WorkoutSummary
  } | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  // Aperçu DEV (?previewRecap) : identifiant factice pour montrer le parcours de publication.
  const feedWorkoutId = recapData
    ? previewRecap && import.meta.env.DEV
      ? PREVIEW_FEED_WORKOUT_ID
      : recapData.shareWorkout.id
    : null
  const feedPostId = useMyFeedPostId(feedWorkoutId, recapOpen && !savedOffline)
  const [celebrationQueue, setCelebrationQueue] = useState<WorkoutCelebrationItem[]>([])
  const [finishedWorkoutId, setFinishedWorkoutId] = useState<string | null>(null)
  const [isRecapFlow, setIsRecapFlow] = useState(false)
  const [finishConfirmOpen, setFinishConfirmOpen] = useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [view, setView] = useState<SessionView>(() => readSessionView(user?.id))
  // Changer de vue doit marcher même si le réseau tombe pendant la séance.
  useEffect(() => {
    void Promise.all([loadSimpleWorkoutView(), loadSimpleEmomView()]).catch(() => undefined)
  }, [])
  const [voice, setVoice] = useState(() => readVoiceEnabled(user?.id))
  const [listOpen, setListOpen] = useState(false)
  const sessionLevel = useActiveWorkoutStore((state) => state.sessionLevel)
  const fromCoachProgram = useActiveWorkoutStore((state) => state.programSessionId != null)
  const applySessionLevel = useActiveWorkoutStore((state) => state.applySessionLevel)
  const [circuitIntroOpen, setCircuitIntroOpen] = useState(true)
  const [templateUpdateOpen, setTemplateUpdateOpen] = useState(false)
  const [templateComparison, setTemplateComparison] = useState<{
    before: TemplateExerciseLineSnapshot[]
    after: TemplateExerciseLineSnapshot[]
  } | null>(null)
  const [overloadTeaserOpen, setOverloadTeaserOpen] = useState(false)
  const [overloadQuotaVersion, setOverloadQuotaVersion] = useState(0)
  const [overloadHintsHandled, setOverloadHintsHandled] = useState<Set<string>>(
    () => new Set(),
  )
  const [pendingBadgeUnlocks, setPendingBadgeUnlocks] = useState<BadgeDefinition[]>([])
  const [badgeOverlayOpen, setBadgeOverlayOpen] = useState(false)
  const syncBadges = useSyncMyBadges()

  // Conseil gratuit du jour : par instance (Squat barre ≠ Squat haltères).
  const exerciseInstanceKeys = useMemo(
    () =>
      activeExercises.map((exercise) =>
        exerciseInstanceKey(exercise.exerciseId, exercise.equipment),
      ),
    [activeExercises],
  )
  const overloadUserId = user?.id
  const dailyOverloadExerciseId = useMemo(() => {
    if (!overloadUserId || exerciseInstanceKeys.length === 0) {
      return null
    }
    return resolveDailyOverloadExerciseId(overloadUserId, exerciseInstanceKeys)
  }, [exerciseInstanceKeys, overloadUserId])
  const freeOverloadAdviceState = useMemo(() => {
    if (!user?.id) {
      return null
    }
    return getFreeOverloadAdviceState(user.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- overloadQuotaVersion force la relecture du quota stocké hors React.
  }, [user?.id, overloadQuotaVersion])

  const wearSyncEnabled =
    sessionMode !== 'emom' &&
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === 'android'
  const { watchAvailable, watchStatusLabel, needsWearInstall, promptWearInstall } =
    useWearWorkoutSync(wearSyncEnabled && Boolean(startedAt))
  const isEmomSession = sessionMode === 'emom'
  const emomSlots = useMemo(
    () => (isEmomSession ? buildEmomSlots(activeExercises) : []),
    [activeExercises, isEmomSession],
  )
  const emomCurrentSlot = emom
    ? getSlotForMinute(emomSlots, emom.currentMinuteIndex)
    : null
  const emomCurrentExerciseIndices = getSlotExerciseIndices(emomCurrentSlot)
  const emomCurrentExerciseLabel = useMemo(() => {
    if (!isEmomSession || emomCurrentExerciseIndices.length === 0) {
      return null
    }

    return emomCurrentExerciseIndices
      .map((index) =>
        getStepExerciseDisplayName(activeExercises, { exerciseIndex: index, setIndex: 0 }, exerciseLocale),
      )
      .join(' · ')
  }, [activeExercises, emomCurrentExerciseIndices, exerciseLocale, isEmomSession])
  const emomProgressPercent = emom
    ? emom.phase === 'countdown'
      ? 0
      : emom.phase === 'complete'
        ? 100
        : Math.min(100, (emom.currentMinuteIndex / emom.totalMinutes) * 100)
    : null
  const emomComplete = emom
    ? emom.phase === 'complete' || isEmomComplete(emom.currentMinuteIndex, emom.totalMinutes)
    : false
  const effectiveTemplateId = sourceTemplateId ?? initialTemplateId
  const { data: sourceTemplate } = useWorkoutTemplate(effectiveTemplateId ?? '')
  const saveWorkoutTemplate = useSaveWorkoutTemplate()
  const { history: templateSetHistory } = useLastTemplateSetHistory(
    effectiveTemplateId,
    { includeRpe: rpeEnabled },
  )
  const setHistory = useMemo(() => {
    if (effectiveTemplateId) {
      return templateSetHistory
    }

    return buildExerciseSetHistoryFromWorkouts(
      activeExercises,
      allWorkouts ?? [],
      { includeRpe: rpeEnabled },
    )
  }, [
    activeExercises,
    allWorkouts,
    effectiveTemplateId,
    rpeEnabled,
    templateSetHistory,
  ])
  const showLastSetColumn = activeExercises.length > 0

  const steps = buildCircuitSteps(activeExercises)
  const completedCount = countCompletedSets(activeExercises)
  const finishConfirmation = describeFinishConfirmation(
    completedCount,
    countPlannedSets(activeExercises),
  )
  const currentCelebration = celebrationQueue[0] ?? null

  useEffect(() => {
    if (!import.meta.env.DEV || (!previewWorkoutCelebration && !previewRecap)) {
      return
    }

    const model = buildPreviewRecapModel(previewRecap !== 'nowear')
    setRecapData({
      model,
      records: [],
      shareWorkout: {
        id: '__draft__',
        title: model.title,
        started_at: model.startedAt,
        ended_at: model.endedAt,
        workout_exercises: [],
      },
    })
    setIsRecapFlow(true)

    if (!previewWorkoutCelebration) {
      setRecapOpen(true)
      return
    }

    setCelebrationQueue([
      previewWorkoutCelebration === 'planned'
        ? { kind: 'planned' }
        : { kind: 'weekly_streak', streak: previewWeeklyStreak ?? 3 },
    ])
  }, [previewRecap, previewWeeklyStreak, previewWorkoutCelebration])

  function dismissCelebration() {
    const nextQueue = celebrationQueue.slice(1)
    setCelebrationQueue(nextQueue)

    if (nextQueue.length > 0) {
      return
    }

    if (pendingBadgeUnlocks.length > 0) {
      setBadgeOverlayOpen(true)
      return
    }

    setRecapOpen(true)
  }

  function dismissBadgeOverlay() {
    setBadgeOverlayOpen(false)
    setRecapOpen(true)
  }
  const allSetsComplete = isWorkoutComplete(
    steps,
    activeExercises,
    lastCompletedStep,
  )

  useEffect(() => {
    const startedAt = useActiveWorkoutStore.getState().startedAt
    if (startedAt) {
      return
    }

    void hydrate()
  }, [hydrate])

  async function saveFinishedWorkout(updateTemplate: boolean) {
    // Garde synchrone : `isSaving` n'est visible qu'au rendu suivant, un double appui
    // relançait l'enregistrement.
    if (saveInFlightRef.current) {
      return
    }
    saveInFlightRef.current = true
    setTemplateUpdateOpen(false)
    setTemplateComparison(null)
    setIsSaving(true)
    setIsRecapFlow(true)
    setSavedOffline(false)
    setError(null)
    setMessage(null)

    const storeSnapshot = useActiveWorkoutStore.getState()
    const exercisesSnapshot = storeSnapshot.exercises
    const defaultRestSnapshot = storeSnapshot.defaultRestSeconds
    const templateIdSnapshot = storeSnapshot.sourceTemplateId

    // RS-P2-02 : séance anormalement longue → proposer l'heure de la dernière série.
    let endedAtOverride: string | undefined
    if (storeSnapshot.startedAt) {
      const suggestion = suggestedEndForLongWorkout(
        storeSnapshot.startedAt,
        new Date().toISOString(),
        lastCompletedSetAt(exercisesSnapshot),
      )
      if (
        suggestion &&
        (await requestConfirm({
          title: 'Séance très longue',
          description: `Cette séance dure plus de 4 h. La terminer à l’heure de la dernière série (${new Date(
            suggestion,
          ).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}) ?`,
          confirmLabel: 'Oui, à la dernière série',
          cancelLabel: 'Non, maintenant',
        }))
      ) {
        endedAtOverride = suggestion
      }
    }

    try {
      const draft = await finishWorkout({ endedAt: endedAtOverride })
      if (!draft) {
        setError('Séance introuvable.')
        return
      }

      const validatedExercises = isEmomSession
        ? getEmomExercisesForSync(
            activeExercises,
            draft.emom?.minuteLogs ?? {},
            buildEmomSlots(activeExercises),
          )
        : getValidatedExercisesForSync(draft.exercises)
      const endedAt = draft.endedAt ?? new Date().toISOString()

      const heartRatePromise = readHeartRateSummary(draft.startedAt, endedAt)
      let savedWorkoutId: string | null = null

      try {
        const result = await saveFinishedDraft(nhost, draft, validatedExercises)
        if (result.status === 'saved') {
          setFinishedWorkoutId(result.workoutId)
          savedWorkoutId = result.workoutId
        } else {
          // RS-P1-05 : hors ligne, la séance est en file ; le récap s'affiche quand même.
          setSavedOffline(true)
        }
        trackFunnelStep('workout_completed')
      } catch (syncError) {
        void pushWorkoutSession(draft, endedAt).catch(() => undefined)
        throw syncError
      }

      void pushWorkoutSession(draft, endedAt).catch(() => undefined)

      if (updateTemplate && templateIdSnapshot) {
        if (!sourceTemplate) {
          throw new Error('Impossible de mettre à jour le modèle pour le moment.')
        }

        await saveWorkoutTemplate.mutateAsync({
          templateId: templateIdSnapshot,
          name: sourceTemplate.name,
          folderName: sourceTemplate.folder_name ?? null,
          defaultRestSeconds:
            sourceTemplate.default_rest_seconds ?? DEFAULT_GLOBAL_REST_SECONDS,
          exercises: activeExercisesToTemplateDrafts(
            exercisesSnapshot,
            defaultRestSnapshot,
          ),
        })
      }

      // Sans attendre : hors ligne, React Query met le rechargement en pause jusqu'au
      // retour du réseau et le récap (RS-P1-05) restait bloqué sur « Enregistrement… ».
      void queryClient.invalidateQueries({ queryKey: ['workouts'] })

      const [heartRate, heartRateHistory] = await Promise.all([
        heartRatePromise,
        fetchRecentWorkoutHeartRates(nhost, draft.startedAt),
      ])
      const volumeKg = computeDraftVolume(validatedExercises)
      const workoutSummary = draftToWorkoutSummary(
        {
          title: draft.title,
          startedAt: draft.startedAt,
          exercises: validatedExercises,
        },
        endedAt,
        exerciseCatalog,
      )

      // Historique complet des exercices ; hors ligne ou en échec, les 100 séances en cache.
      const recordHistory =
        savedWorkoutId && user
          ? await fetchRecordHistory(nhost, user.id, workoutSummary).catch(() => null)
          : null
      const records = detectWorkoutPersonalRecords(
        workoutSummary,
        recordHistory ?? allWorkouts ?? [],
      )
      const estimatedCaloriesKcal = estimateWorkoutCalories({
        startedAt: draft.startedAt,
        endedAt,
        volumeKg,
        completedSets: completedCount,
        bodyWeightKg: bodyWeightKg ?? undefined,
        avgHeartRateBpm: heartRate?.avgBpm,
      })
      const model = buildRecapModel({
        workout: draftToRecapInput({
          title: draft.title,
          startedAt: draft.startedAt,
          endedAt,
          sessionMode: draft.sessionMode ?? 'circuit',
          templateId: draft.sourceTemplateId ?? null,
          exercises: validatedExercises,
        }),
        history: historyToRecapInputs(allWorkouts ?? []),
        records,
        bodyIntensities: computeWorkoutBodyIntensities(validatedExercises),
        kcal: estimatedCaloriesKcal,
        heartRate,
        maxHeartRate,
        heartRateHistory,
        adjusted: adjustmentLevelOfDraft(draft) != null,
      })

      setRecapData({
        model,
        records,
        shareWorkout: {
          ...workoutSummary,
          id: savedWorkoutId ?? '__draft__',
          workout_template_id: draft.sourceTemplateId ?? null,
        },
      })

      if (savedWorkoutId && model.heart) {
        void saveWorkoutHeartRate(nhost, {
          workoutId: savedWorkoutId,
          perMinute: model.heart.perMinute,
          zoneMinutes: model.heart.zoneMinutes,
          avgBpm: model.heart.avgBpm,
          maxBpm: model.heart.maxBpm,
          referenceMaxBpm: maxHeartRate,
        })
      }

      const celebrations = buildWorkoutCelebrations({
        sessions: scheduledSessions,
        existingWorkouts: streakWorkouts,
        workoutTemplateId: draft.sourceTemplateId ?? null,
        startedAt: draft.startedAt,
      })

      // Séance en file hors ligne : pas encore en base, rien à débloquer (et la mutation
      // resterait en pause jusqu'au retour du réseau, bloquant le récap).
      const noBadges = { keys: [] as string[], definitions: [] as BadgeDefinition[] }
      const badgeResult = savedWorkoutId
        ? await syncBadges.mutateAsync().catch(() => noBadges)
        : noBadges
      const unlockedBadges = badgeResult.definitions
      setPendingBadgeUnlocks(unlockedBadges)

      if (celebrations.length > 0) {
        setCelebrationQueue(celebrations)
      } else if (unlockedBadges.length > 0) {
        setBadgeOverlayOpen(true)
      } else {
        setRecapOpen(true)
      }
    } catch (finishError) {
      setIsRecapFlow(false)
      setError(
        describeActionError(finishError, 'Impossible de terminer la séance.'),
      )
    } finally {
      saveInFlightRef.current = false
      setIsSaving(false)
    }
  }

  async function handleFinish() {
    setFinishConfirmOpen(false)

    if (!isEmomSession && completedCount === 0) {
      setError('Validez au moins une série avant de terminer.')
      return
    }

    const templateId = sourceTemplateId
    if (!templateId) {
      await saveFinishedWorkout(false)
      return
    }

    const before =
      sourceTemplateExerciseLineup && sourceTemplateExerciseLineup.length > 0
        ? sourceTemplateExerciseLineup
        : sourceTemplate
          ? snapshotFromTemplateDrafts(templateToDraft(sourceTemplate).exercises)
          : null

    if (!before) {
      await saveFinishedWorkout(false)
      return
    }

    const after = snapshotExerciseLineup(activeExercises)
    if (!templateLineupChanged(before, after)) {
      await saveFinishedWorkout(false)
      return
    }

    setTemplateComparison({ before, after })
    setTemplateUpdateOpen(true)
  }

  if (!startedAt && !isRecapFlow) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Séance active
          </p>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9 shrink-0 -ml-2"
              aria-label="Retour"
              onClick={() => router.history.back()}
            >
              <ArrowLeft className="size-5" />
            </Button>
            <h1 className="font-display text-2xl font-black text-foreground">
              Nouvelle séance
            </h1>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Composez votre séance, réordonnez les exercices et suivez votre surcharge.
          </p>
        </div>
        <StartWorkoutForm initialTemplateId={initialTemplateId} />
      </div>
    )
  }

  if (!startedAt && isRecapFlow) {
    return (
      <>
        <div className="space-y-4">
          <PageHeader
            eyebrow="Séance terminée"
            title={recapData?.model.title ?? 'Séance'}
            description={
              isSaving ? 'Enregistrement en cours…' : 'Consultez votre récap ci-dessous.'
            }
          />
        </div>
        <WorkoutRecapScreen
          open={recapOpen}
          model={recapData?.model ?? null}
          records={recapData?.records ?? []}
          pendingSync={savedOffline}
          onClose={() => {
            setRecapOpen(false)
            setShareOpen(false)
            setPublishOpen(false)
            setIsRecapFlow(false)
            setCelebrationQueue([])
            // La séance est terminée : retour à l'accueil, pas au formulaire « Nouvelle séance ».
            void navigate({ to: '/app', replace: true })
          }}
          onShare={() => setShareOpen(true)}
          onPublishToFeed={feedPostId.isSuccess ? () => setPublishOpen(true) : undefined}
          publishedToFeed={Boolean(feedPostId.data)}
          onViewDetails={() => {
            setRecapOpen(false)
            setShareOpen(false)
            setPublishOpen(false)
            setIsRecapFlow(false)
            setCelebrationQueue([])
            setPendingBadgeUnlocks([])
            if (finishedWorkoutId) {
              void navigate({
                to: '/app/workouts/$workoutId',
                params: { workoutId: finishedWorkoutId },
              })
              return
            }
            void navigate({ to: '/app/sessions', search: { tab: 'history' } })
          }}
        />
        {recapData ? (
          <WorkoutShareDialog
            open={shareOpen}
            onOpenChange={setShareOpen}
            workout={recapData.shareWorkout}
            recapModel={recapData.model}
          />
        ) : null}
        {recapData && feedWorkoutId ? (
          <FeedPublishDrawer
            open={publishOpen}
            onOpenChange={setPublishOpen}
            workoutId={feedWorkoutId}
            model={recapData.model}
          />
        ) : null}
        <WorkoutCelebrationOverlay
          open={currentCelebration !== null}
          variant={currentCelebration?.kind ?? 'planned'}
          weeklyStreak={
            currentCelebration?.kind === 'weekly_streak' ? currentCelebration.streak : undefined
          }
          onClose={dismissCelebration}
        />
        <BadgeUnlockOverlay
          badges={pendingBadgeUnlocks}
          open={badgeOverlayOpen}
          onClose={dismissBadgeOverlay}
        />
      </>
    )
  }

  const firstExercise = activeExercises[0]
  const adjustPreview: AdjustPreview | null = firstExercise
    ? {
        line: { ...firstExercise, ...firstExercise.plannedTarget, sets: firstExercise.plannedSets ?? firstExercise.sets },
        emom: isEmomSession,
      }
    : null
  // EMOM : une fois la première minute faite, la cible ne change plus.
  const canAdjust = activeExercises.length > 0 && !(isEmomSession && Object.keys(emom?.minuteLogs ?? {}).length > 0)

  const simple = view === 'simple'
  function requestFinish() {
    if (!isEmomSession && completedCount === 0) {
      setError('Validez au moins une série avant de terminer.')
      return
    }
    setError(null)
    setFinishConfirmOpen(true)
  }
  function changeView(next: SessionView) {
    saveSessionView(next, user?.id)
    setView(next)
    window.scrollTo({ top: 0 })
  }
  const sessionMenu = (
    <SessionMenu
      view={view}
      disabled={isSaving}
      onViewChange={changeView}
      voice={voice}
      onVoiceChange={canSpeak() ? (enabled) => {
        saveVoiceEnabled(enabled, user?.id)
        setVoice(enabled)
      } : undefined}
      onAdjust={canAdjust ? () => setAdjustOpen(true) : undefined}
      onOpenList={simple && !isEmomSession ? () => setListOpen(true) : undefined}
      onHome={() => void navigate({ to: '/app' })}
      onFinish={simple ? requestFinish : undefined}
      onCancel={() => setCancelConfirmOpen(true)}
    />
  )

  return (
    <div
      className={
        simple ? 'space-y-3' : isResting || isHolding ? 'space-y-3 pb-44' : 'space-y-3 pb-24'
      }
    >
      <AdjustSessionSheet
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        preview={adjustPreview}
        initial={sessionLevel}
        completedSets={activeExercises.reduce((n, e) => n + e.sets.filter((s) => s.completedAt).length, 0)}
        coachSession={fromCoachProgram}
        onConfirm={(level) => {
          if (level === sessionLevel) return
          const before = sessionLevel
          void applySessionLevel(level)
          toast(level === 'planned' ? 'Séance prévue rétablie.' : level === 'light' ? 'Version allégée appliquée.' : 'Version douce appliquée.', {
            action: { label: 'Annuler', onClick: () => void applySessionLevel(before) },
          })
        }}
      />
      <DeviationReasonDialog
        open={reasonExerciseIndex !== null}
        onSelect={(reason) => {
          if (reasonExerciseIndex !== null) {
            void setExerciseDeviationReason(reasonExerciseIndex, reason)
          }
          setReasonExerciseIndex(null)
        }}
        onSkip={() => setReasonExerciseIndex(null)}
      />
      {simple ? (
        <Suspense fallback={<div className="min-h-svh" aria-busy="true" />}>
          {isEmomSession ? (
            <SimpleEmomView menu={sessionMenu} onFinish={requestFinish} onOpenFull={() => changeView('full')} />
          ) : (
            <SimpleWorkoutView
              voice={voice}
              menu={sessionMenu}
              history={setHistory}
              listOpen={listOpen}
              onListOpenChange={setListOpen}
              onFinish={requestFinish}
              onOpenFull={() => changeView('full')}
            />
          )}
        </Suspense>
      ) : (
      <>
      {wearSyncEnabled ? (
        needsWearInstall ? (
          <Button
            type="button"
            variant="soft"
            size="sm"
            className="h-auto rounded-full px-3 py-1 text-xs"
            onClick={() => void promptWearInstall()}
          >
            {watchStatusLabel}
          </Button>
        ) : (
          <Pill tone={watchAvailable ? 'secondary' : 'default'}>
            {watchStatusLabel}
          </Pill>
        )
      ) : null}

      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <h1 className="min-w-0 truncate text-2xl font-bold tracking-[-0.01em] text-foreground">
            {title}
          </h1>
          <span className="flex shrink-0 items-center gap-1.5 rounded-xl bg-surface2 px-2.5 py-1 text-xs font-semibold text-brand-accent">
            <span className="size-1.5 rounded-full bg-brand-accent" aria-hidden />
            {isEmomSession ? 'EMOM' : 'En cours'}
          </span>
        </div>
        {sessionMenu}
      </div>

      {startedAt ? (
        <ActiveWorkoutSummaryTile
          startedAt={startedAt}
          exercises={activeExercises}
          currentExerciseLabel={isEmomSession ? emomCurrentExerciseLabel : currentExerciseLabel}
          sessionMode={sessionMode}
          emomMinuteLabel={
            emom
              ? emom.phase === 'countdown'
                ? `Départ dans ${emom.countdownSecondsLeft ?? 0}s`
                : `Minute ${Math.min(emom.currentMinuteIndex + 1, emom.totalMinutes)} / ${emom.totalMinutes}`
              : null
          }
          emomProgressPercent={emomProgressPercent}
          levelLabel={sessionLevel === 'planned' ? null : sessionLevel === 'light' ? 'Version allégée' : 'Version douce'}
          onChangeLevel={canAdjust ? () => setAdjustOpen(true) : undefined}
        />
      ) : null}

      {simpleTip.visible ? (
        <div className="flex items-center gap-3 rounded-[20px] bg-surface2 py-2 pl-4 pr-2" role="note">
          <Smartphone className="size-5 shrink-0 text-accent-ui" aria-hidden />
          <p className="min-w-0 flex-1 text-sm leading-snug">
            <span className="font-semibold">Trop de chiffres ?</span> Un exercice à la fois, un seul bouton.
          </p>
          <Button type="button" variant="ghost" className="h-11 px-3 font-semibold text-brand-accent" onClick={() => { simpleTip.dismiss(); changeView('simple') }}>Essayer</Button>
          <button type="button" aria-label="Fermer" className="flex size-11 items-center justify-center text-text2" onClick={simpleTip.dismiss}><X className="size-4" aria-hidden /></button>
        </div>
      ) : null}

      {isEmomSession ? (
        <ActiveWorkoutEmomView />
      ) : (
      <>
        <div className="flex items-start gap-3 rounded-[20px] bg-surface py-3.5 pl-5 pr-3">
          <ListOrdered
            className="mt-0.5 size-5 shrink-0 text-brand-accent"
            strokeWidth={1.75}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-foreground">Circuit</h2>
            {circuitIntroOpen ? (
              <p className="mt-0.5 text-[13px] leading-[1.45] text-text2">
                Validez les séries dans l'ordre qui vous convient. Les supersets alternent automatiquement.
              </p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label={circuitIntroOpen ? 'Réduire' : 'Développer'}
            aria-expanded={circuitIntroOpen}
            className="flex size-11 shrink-0 items-center justify-center text-text2 outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus"
            onClick={() => setCircuitIntroOpen((open) => !open)}
          >
            <ChevronUp
              className={circuitIntroOpen ? 'size-5' : 'size-5 rotate-180'}
              strokeWidth={1.75}
              aria-hidden
            />
          </button>
        </div>

        {activeExercises.length > 1 && reorderTip.visible ? (
          <TipCard onDismiss={reorderTip.dismiss} data-testid="tip-workout-reorder">
            Astuce : faites glisser la poignée d&apos;un exercice pour changer l&apos;ordre, et
            touchez le numéro d&apos;une série pour ses options.
          </TipCard>
        ) : null}

        {activeExercises.length === 0 ? (
          <div className="flex flex-col items-center rounded-[20px] bg-surface px-4 py-10 text-center">
            <p className="text-sm text-text2">
              Ajoutez votre premier exercice pour commencer le circuit.
            </p>
            <div className="mt-4">
              <ExercisePicker
                triggerLabel="Ajouter un exercice"
                context="active"
                returnTo={{ to: '/app/workout/active' }}
              />
            </div>
          </div>
        ) : (
      <ActiveWorkoutCircuit
        exercises={activeExercises}
        lastCompletedStep={lastCompletedStep}
        workoutStartedAt={startedAt}
        rpeEnabled={rpeEnabled}
        bodyWeightKg={bodyWeightKg ?? undefined}
        templateSetHistory={showLastSetColumn ? setHistory : undefined}
        showLastSetColumn={showLastSetColumn}
        overloadGate={{
          isPremium,
          dailyExerciseId: dailyOverloadExerciseId,
          isFreeQuotaAvailable: !freeOverloadAdviceState?.used,
        }}
        onSelectExercise={(index) => {
          const stepIndex = steps.findIndex((step) => step.exerciseIndex === index)
          if (stepIndex >= 0) {
            goToStep(stepIndex)
          }
        }}
        onReorderExercises={(from, to) => void reorderExercises(from, to)}
        onRemoveExercise={(index) => void removeExercise(index)}
        onReplaceExercise={(exerciseIndex, exercise) =>
          void replaceExerciseWithReason(exerciseIndex, exercise)
        }
        onSwapEquipment={(exerciseIndex, equipment) =>
          void setExerciseEquipment(exerciseIndex, equipment)
        }
        onEditInstance={(exerciseIndex) => setInstanceEditIndex(exerciseIndex)}
        onApplySupersetMembership={(anchor, partners) =>
          void applySupersetMembership(anchor, partners)
        }
        onRemoveFromSuperset={(index) => void removeFromSuperset(index)}
        onUpdateExerciseRest={(index, restSeconds) =>
          void updateExerciseDefaultRest(index, restSeconds)
        }
        onUpdateSet={(exerciseIndex, setIndex, patch) =>
          void updatePlannedSet(exerciseIndex, setIndex, patch)
        }
        onCompleteStep={(exerciseIndex, setIndex) =>
          void completeStep(exerciseIndex, setIndex)
        }
        onStartHold={(exerciseIndex, setIndex) =>
          startHold(exerciseIndex, setIndex)
        }
        onUncompleteStep={(exerciseIndex, setIndex) =>
          void uncompleteStep(exerciseIndex, setIndex)
        }
        onAddPlannedSet={(exerciseIndex) => void addPlannedSet(exerciseIndex)}
        onGenerateWarmup={(exerciseIndex) => {
          void generateWarmupForExercise(exerciseIndex).then((status) => {
            if (status === 'ok') {
              toast.success('Échauffement ajouté avant vos séries de travail.')
            } else if (status !== 'unavailable') {
              toast.error(WARMUP_RESULT_MESSAGES[status])
            }
          })
        }}
        onDeleteSet={(exerciseIndex, setIndex) =>
          void removePlannedSet(exerciseIndex, setIndex)
        }
        onReorderSets={(exerciseIndex, fromIndex, toIndex) =>
          void reorderPlannedSets(exerciseIndex, fromIndex, toIndex)
        }
        onApplyOverloadSuggestion={(exerciseIndex, suggestion) => {
          const exercise = activeExercises[exerciseIndex]
          if (!exercise || !suggestion.actionable) {
            return
          }

          const updatedSets = applyOverloadToWorkingSets(exercise.sets, suggestion)
          updatedSets.forEach((set, setIndex) => {
            if (!isWorkingSet(set)) {
              return
            }

            void updatePlannedSet(exerciseIndex, setIndex, {
              weightKg: set.weightKg,
              reps: set.reps,
              ...(set.durationSeconds != null
                ? { durationSeconds: set.durationSeconds }
                : {}),
              ...(set.distanceKm != null ? { distanceKm: set.distanceKm } : {}),
            })
          })

          setOverloadHintsHandled((previous) => {
            const next = new Set(previous)
            next.add(lineKeyOf(exercise, exerciseIndex))
            return next
          })

          const instanceKey = exerciseInstanceKey(exercise.exerciseId, exercise.equipment)
          if (
            !isPremium &&
            user?.id &&
            instanceKey === dailyOverloadExerciseId &&
            !freeOverloadAdviceState?.used
          ) {
            markFreeOverloadAdviceUsed(user.id, instanceKey)
            setOverloadQuotaVersion((version) => version + 1)
            setOverloadTeaserOpen(true)
          }
        }}
        overloadHintsHandled={overloadHintsHandled}
        onDismissOverloadHint={(lineKey) => {
          setOverloadHintsHandled((previous) => {
            const next = new Set(previous)
            next.add(lineKey)
            return next
          })
        }}
      />
        )}
      </>
      )}

      {!isEmomSession && activeExercises.length > 0 ? (
        <ExercisePicker
          presentLines={activeExercises.map((exercise) => ({
            exerciseId: exercise.exerciseId,
            equipment: exercise.equipment ?? null,
          }))}
          triggerLabel="Ajouter un exercice"
          triggerVariant="outline"
          triggerClassName="min-h-[52px] w-full rounded-[26px] text-[15px]"
          context="active"
          returnTo={{ to: '/app/workout/active' }}
        />
      ) : null}

      {!isEmomSession || emomComplete ? (
        <Button
          type="button"
          variant="pill"
          className="mt-3"
          disabled={isSaving}
          onClick={() => {
            if (!isEmomSession && completedCount === 0) {
              setError('Validez au moins une série avant de terminer.')
              return
            }

            setError(null)
            setFinishConfirmOpen(true)
          }}
        >
          {isSaving ? 'Enregistrement…' : 'Terminer la séance'}
        </Button>
      ) : null}

      </>
      )}

      <AlertDialog open={finishConfirmOpen} onOpenChange={setFinishConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminer la séance ?</AlertDialogTitle>
            <AlertDialogDescription>
              {isEmomSession
                ? 'Votre séance EMOM sera enregistrée avec le temps écoulé et les minutes loguées.'
                : finishConfirmation.saved}
            </AlertDialogDescription>
            {!isEmomSession && finishConfirmation.warning ? (
              <p
                className="text-sm font-semibold text-flame"
                data-testid="finish-remaining-sets"
              >
                {finishConfirmation.warning}
              </p>
            ) : null}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuer la séance</AlertDialogCancel>
            <AlertDialogAction disabled={isSaving} onClick={() => void handleFinish()}>
              Terminer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler la séance ?</AlertDialogTitle>
            <AlertDialogDescription>
              La séance en cours sera abandonnée et vos progrès ne seront pas enregistrés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuer la séance</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                setCancelConfirmOpen(false)
                void (async () => {
                  await cancelWorkout()
                  void navigate({ to: '/app/sessions', search: { tab: 'catalog' } })
                })()
              }}
            >
              Abandonner
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {templateComparison ? (
        <UpdateTemplateFromWorkoutDialog
          open={templateUpdateOpen}
          onOpenChange={(open) => {
            setTemplateUpdateOpen(open)
            if (!open && !isSaving) {
              setTemplateComparison(null)
            }
          }}
          templateName={sourceTemplate?.name ?? title}
          before={templateComparison.before}
          after={templateComparison.after}
          isSaving={isSaving}
          onKeepTemplate={() => void saveFinishedWorkout(false)}
          onUpdateTemplate={() => void saveFinishedWorkout(true)}
        />
      ) : null}

      {message ? (
        <p className="text-sm text-secondary-foreground">{message}</p>
      ) : null}
      {error ? <FormMessage>{error}</FormMessage> : null}

      
      <ExerciseInstanceEditSheet
        open={instanceEditIndex != null}
        onOpenChange={(open) => { if (!open) setInstanceEditIndex(null) }}
        target={
          instanceEditIndex != null
            ? {
                exerciseId: activeExercises[instanceEditIndex]!.exerciseId,
                exerciseName: activeExercises[instanceEditIndex]!.exerciseName,
                exerciseNameFr: activeExercises[instanceEditIndex]!.exerciseNameFr,
                equipment: activeExercises[instanceEditIndex]!.equipment ?? null,
                trackingMode: activeExercises[instanceEditIndex]!.trackingMode ?? null,
                defaultRestSeconds:
                  activeExercises[instanceEditIndex]!.defaultRestSeconds ?? 90,
              }
            : null
        }
        onEquipmentChange={(equipment) => {
          if (instanceEditIndex == null) {
            return
          }
          const line = activeExercises[instanceEditIndex]
          if (!line) {
            return
          }
          const resolved = resolveCatalogExerciseForEquipment(
            line.exerciseId,
            equipment,
            exerciseCatalog,
          )
          const catalog: ReplaceExerciseSelection | undefined = resolved
            ? {
                id: resolved.id,
                name: resolved.name,
                name_fr: resolved.name_fr,
                muscle_group: resolved.muscle_group,
                equipment,
                tracking_mode: resolved.tracking_mode,
              }
            : undefined
          void setExerciseEquipment(instanceEditIndex, equipment, catalog)
        }}
        onTrackingModeChange={(trackingMode) => {
          if (instanceEditIndex != null) {
            void setExerciseTrackingMode(instanceEditIndex, trackingMode)
          }
        }}
        onRestChange={(restSeconds) => {
          if (instanceEditIndex != null) {
            void updateExerciseDefaultRest(instanceEditIndex, restSeconds)
          }
        }}
      />
      <ActiveWorkoutTimerDrivers />
      {!simple || isEmomSession ? <SetAnnouncer enabled={voice} /> : null}
      {!simple && !isEmomSession ? <ActiveWorkoutHoldTimerOverlay /> : null}
      {!simple && !isEmomSession ? <ActiveWorkoutRestTimerOverlay /> : null}

      {!simple && !isEmomSession && allSetsComplete ? (
        <ActiveWorkoutFinishFab
          disabled={isSaving}
          onFinish={() => {
            setError(null)
            setFinishConfirmOpen(true)
          }}
        />
      ) : null}

      {!simple && isEmomSession && emomComplete ? (
        <ActiveWorkoutFinishFab
          disabled={isSaving}
          subtitle="Temps écoulé — enregistrez la séance"
          onFinish={() => {
            setError(null)
            setFinishConfirmOpen(true)
          }}
        />
      ) : null}

      <OverloadTeaserOverlay
        open={overloadTeaserOpen}
        onClose={() => setOverloadTeaserOpen(false)}
      />
    </div>
  )
}
