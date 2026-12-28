import { Calculator, Check, Flame } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ActiveSetOptionsDrawer } from '@/components/workout/ActiveSetOptionsDrawer'
import { deviationReasonLabel } from '@/lib/workout/prescription-deviation'
import { CoachExerciseDrawer } from '@/components/workout/CoachExerciseDrawer'
import { ExerciseDetailDrawer } from '@/components/workout/ExerciseDetailDrawer'
import { ExerciseOverloadHint } from '@/components/workout/ExerciseOverloadHint'
import { ExerciseReorderDrawer } from '@/components/workout/ExerciseReorderDrawer'
import { LastSetPerformanceHint } from '@/components/workout/LastSetPerformanceHint'
import { PlateCalculatorDrawer } from '@/components/workout/PlateCalculatorDrawer'
import { RpeDrawer } from '@/components/workout/RpeDrawer'
import { RpeSelect } from '@/components/workout/RpeSelect'
import { SortableExerciseList } from '@/components/workout/SortableExerciseList'
import {
  ExerciseStatsDrawer,
  type ExerciseStatsDrawerTarget,
} from '@/components/stats/ExerciseStatsDrawer'
import { Label } from '@/components/ui/label'
import { RestSecondsInput } from '@/components/workout/RestSecondsInput'
import type { SetRowState } from '@/components/workout/set-row-state'
import { getSetPerformanceColumnLabels } from '@/components/workout/set-performance-fields'
import { SetPerformanceInputs } from '@/components/workout/SetPerformanceInputs'
import { cn } from '@/lib/utils'
import { vibrateSoftTick } from '@/lib/workout/timer-haptics'
import { SetPrescriptionExtras } from '@/components/workout/SetPrescriptionExtras'
import { SetQuickAdjust } from '@/components/workout/SetQuickAdjust'
import { formatSetTargetHints } from '@/lib/workout/set-prescription'
import type { ActiveExerciseEntry, ActiveSet } from '@/lib/workout/active-store'
import {
  getExerciseTrackingKind,
  isHoldCapableExercise,
} from '@/lib/workout/exercise-tracking'
import {
  buildCircuitSteps,
  findNextStepIndexAfter,
  stepKey,
  type CircuitStep,
} from '@/lib/workout/workout-circuit'
import {
  getLastSetSummary,
  historyLineKeys,
  type TemplateSetHistory,
} from '@/lib/workout/template-set-history'
import type { OverloadSuggestion } from '@/lib/workout/progressive-overload'
import { scrollElementIntoViewWhenReady } from '@/lib/stats/scroll-to-featured'
import { formatActiveExerciseCollapsedSummary } from '@/lib/workout/format-exercise-collapsed-summary'
import type { RpeValue } from '@/lib/workout/rpe-values'
import { exerciseInstanceKey } from '@/lib/workout/exercise-instance-key'
import { useAddedLoadColumn } from '@/hooks/useAddedLoadColumn'
import { lineKeyOf } from '@/lib/workout/line-key'
import { isPlateCalculatorEligible } from '@/lib/workout/plate-calculator'
import { isWarmupGeneratorEligible } from '@/lib/workout/warmup-sets'
import { isWorkingSet } from '@/lib/workout/progressive-overload'
import { Button } from '@/components/ui/button'
import { EventBoundary } from '@/components/ui/event-boundary'

type ActiveWorkoutCircuitProps = {
  exercises: ActiveExerciseEntry[]
  lastCompletedStep: CircuitStep | null
  workoutStartedAt: string | null
  rpeEnabled: boolean
  showLastSetColumn?: boolean
  templateSetHistory?: TemplateSetHistory
  onSelectExercise: (exerciseIndex: number) => void
  onReorderExercises: (fromIndex: number, toIndex: number) => void
  onRemoveExercise: (exerciseIndex: number) => void
  onSwapEquipment?: (exerciseIndex: number, equipment: string) => void
  onEditInstance?: (exerciseIndex: number) => void
  onReplaceExercise: (exerciseIndex: number, exercise: {
    id: string
    name: string
    muscle_group?: string | null
    equipment?: string | null
  }) => void
  onApplySupersetMembership: (anchorIndex: number, partnerIndices: number[]) => void
  onRemoveFromSuperset: (exerciseIndex: number) => void
  onUpdateExerciseRest: (exerciseIndex: number, restSeconds: number) => void
  onUpdateSet: (
    exerciseIndex: number,
    setIndex: number,
    patch: {
      weightKg?: number | null
      reps?: number | null
      durationSeconds?: number | null
      rpe?: number | null
      setType?: ActiveSet['setType']
    },
  ) => void
  onCompleteStep: (exerciseIndex: number, setIndex: number) => void
  onStartHold: (exerciseIndex: number, setIndex: number) => void
  onUncompleteStep: (exerciseIndex: number, setIndex: number) => void
  onAddPlannedSet: (exerciseIndex: number) => void
  /** Spec workout-warmup-generator : génère les échauffements de l'exercice. */
  onGenerateWarmup?: (exerciseIndex: number) => void
  onDeleteSet: (exerciseIndex: number, setIndex: number) => void
  onReorderSets: (exerciseIndex: number, fromIndex: number, toIndex: number) => void
  onApplyOverloadSuggestion?: (
    exerciseIndex: number,
    suggestion: OverloadSuggestion,
  ) => void
  /** `lineKey` des lignes dont l'indice de surcharge a été traité dans cette séance. */
  overloadHintsHandled?: ReadonlySet<string>
  onDismissOverloadHint?: (lineKey: string) => void
  bodyWeightKg?: number
  overloadGate?: {
    isPremium: boolean
    dailyExerciseId: string | null
    isFreeQuotaAvailable: boolean
  } | null
}

/** Grille partagée en-tête / lignes : # · Préc. · champs · action (maquette Séance). */
/**
 * Disque visuel de 36 px conservé (grille de la ligne), zone tactile étendue à 44 px
 * (rule 36 : cibles ≥ 44, souvent avec des gants).
 */
const SET_BUTTON_HIT_AREA =
  "relative before:absolute before:-inset-1 before:rounded-full before:content-['']"

function buildSetGridTemplate({
  showLastSetColumn,
  fieldCount,
}: {
  showLastSetColumn: boolean
  fieldCount: number
}) {
  return [
    '32px',
    // min 5.5rem ≈ éditeur modèle (4.25rem @10px) recalibré pour le text-[13px] séance
    showLastSetColumn ? 'minmax(5.5rem,0.9fr)' : null,
    ...Array.from({ length: fieldCount }, () => 'minmax(0,1fr)'),
    '40px',
  ]
    .filter(Boolean)
    .join(' ')
}

export function ActiveWorkoutCircuit({
  exercises,
  lastCompletedStep,
  workoutStartedAt,
  rpeEnabled,
  showLastSetColumn = false,
  templateSetHistory,
  onSelectExercise,
  onReorderExercises,
  onRemoveExercise,
  onReplaceExercise,
  onSwapEquipment,
  onEditInstance,
  onApplySupersetMembership,
  onRemoveFromSuperset,
  onUpdateExerciseRest,
  onUpdateSet,
  onCompleteStep,
  onStartHold,
  onUncompleteStep,
  onAddPlannedSet,
  onGenerateWarmup,
  onDeleteSet,
  onReorderSets,
  onApplyOverloadSuggestion,
  overloadHintsHandled,
  onDismissOverloadHint,
  bodyWeightKg,
  overloadGate,
}: ActiveWorkoutCircuitProps) {
  const steps = buildCircuitSteps(exercises)
  const historyKeys = historyLineKeys(exercises)
  const addedLoadColumn = useAddedLoadColumn(exercises)
  const nextPendingStepIndex = findNextStepIndexAfter(steps, exercises, lastCompletedStep)
  const targetStep =
    nextPendingStepIndex != null ? steps[nextPendingStepIndex] ?? null : null
  const targetStepKey = targetStep ? stepKey(targetStep) : null
  const activeExerciseIndex = targetStep?.exerciseIndex ?? -1
  const lastAutoScrolledStepKeyRef = useRef<string | null>(null)
  const [reorderOpen, setReorderOpen] = useState(false)
  const [statsExercise, setStatsExercise] = useState<ExerciseStatsDrawerTarget | null>(
    null,
  )
  const [detailExercise, setDetailExercise] = useState<ActiveExerciseEntry | null>(null)
  const [coachExercise, setCoachExercise] = useState<ActiveExerciseEntry | null>(null)
  const [setOptions, setSetOptions] = useState<{
    exerciseIndex: number
    setIndex: number
  } | null>(null)
  const [pendingRpeStep, setPendingRpeStep] = useState<{
    exerciseIndex: number
    setIndex: number
  } | null>(null)
  const [plateTarget, setPlateTarget] = useState<{
    exerciseIndex: number
    setIndex: number
  } | null>(null)
  const plateExercise =
    plateTarget != null ? exercises[plateTarget.exerciseIndex] ?? null : null
  const plateSet =
    plateTarget != null ? plateExercise?.sets[plateTarget.setIndex] ?? null : null

  const pendingRpeExercise =
    pendingRpeStep != null ? exercises[pendingRpeStep.exerciseIndex] ?? null : null
  const pendingRpeSet =
    pendingRpeStep != null
      ? pendingRpeExercise?.sets[pendingRpeStep.setIndex] ?? null
      : null

  const selectedExercise =
    setOptions != null ? exercises[setOptions.exerciseIndex] ?? null : null

  useEffect(() => {
    lastAutoScrolledStepKeyRef.current = null
  }, [workoutStartedAt])

  useEffect(() => {
    if (!targetStepKey || exercises.length === 0) {
      return
    }

    if (lastAutoScrolledStepKeyRef.current === targetStepKey) {
      return
    }

    // Mark before scrolling so Strict Mode remounts / cleanup don't retrigger.
    lastAutoScrolledStepKeyRef.current = targetStepKey

    return scrollElementIntoViewWhenReady(
      () =>
        document.querySelector(
          `[data-circuit-step-key="${CSS.escape(targetStepKey)}"]`,
        ) as HTMLDivElement | null,
      {
        behavior: 'smooth',
        block: 'center',
      },
    )
  }, [exercises.length, targetStepKey])

  function handleToggleAddedLoad(exerciseIndex: number, visible: boolean) {
    addedLoadColumn.setOpened(exerciseIndex, visible)
    if (visible) {
      return
    }
    // Une série validée garde son lest.
    for (const set of exercises[exerciseIndex]?.sets ?? []) {
      if (!set.completedAt && set.weightKg != null) {
        onUpdateSet(exerciseIndex, set.setIndex, { weightKg: null })
      }
    }
  }

  function handleAddWarmupSet(exerciseIndex: number) {
    const nextSetIndex = exercises[exerciseIndex]?.sets.length
    if (nextSetIndex == null) {
      return
    }

    onAddPlannedSet(exerciseIndex)
    onUpdateSet(exerciseIndex, nextSetIndex, { setType: 'warmup' })
  }

  function handleCompleteStep(exerciseIndex: number, setIndex: number) {
    const exercise = exercises[exerciseIndex]
    const set = exercise?.sets[setIndex]
    const isLastSetOfExercise = setIndex === (exercise?.sets.length ?? 0) - 1

    if (rpeEnabled && isLastSetOfExercise && set?.rpe == null) {
      setPendingRpeStep({ exerciseIndex, setIndex })
      return
    }

    completeStepWithFeedback(exerciseIndex, setIndex)
  }

  /** Validation d'une série : retour tactile court (gants, sueur, écran non regardé). */
  function completeStepWithFeedback(exerciseIndex: number, setIndex: number) {
    vibrateSoftTick()
    onCompleteStep(exerciseIndex, setIndex)
  }

  function handlePendingRpeSelect(rpe: RpeValue) {
    if (!pendingRpeStep) {
      return
    }

    onUpdateSet(pendingRpeStep.exerciseIndex, pendingRpeStep.setIndex, { rpe })
    completeStepWithFeedback(pendingRpeStep.exerciseIndex, pendingRpeStep.setIndex)
    setPendingRpeStep(null)
  }

  function handlePendingRpeClose(open: boolean) {
    if (open || !pendingRpeStep) {
      return
    }

    completeStepWithFeedback(pendingRpeStep.exerciseIndex, pendingRpeStep.setIndex)
    setPendingRpeStep(null)
  }

  /** Série visée par le calculateur : prochaine série à faire de l'exercice, sinon la 1re non validée. */
  function plateCalculatorSetIndex(exerciseIndex: number): number | null {
    const exercise = exercises[exerciseIndex]
    if (
      !exercise ||
      !isPlateCalculatorEligible({
        name: exercise.exerciseName,
        equipment: exercise.equipment ?? null,
        tracking_mode: exercise.trackingMode,
      })
    ) {
      return null
    }

    if (targetStep?.exerciseIndex === exerciseIndex) {
      return targetStep.setIndex
    }

    const firstOpen = exercise.sets.find((set) => !set.completedAt)
    return firstOpen ? firstOpen.setIndex : null
  }

  function renderSetRow(exerciseIndex: number, setIndex: number) {
    const exercise = exercises[exerciseIndex]
    const set = exercise?.sets[setIndex]
    if (!exercise || !set) {
      return null
    }

    const globalStepIndex = steps.findIndex(
      (step) => step.exerciseIndex === exerciseIndex && step.setIndex === setIndex,
    )
    const isCompleted = Boolean(set.completedAt)
    const isNextToDo = globalStepIndex === nextPendingStepIndex && !isCompleted
    const rowState: SetRowState = isCompleted
      ? 'done'
      : isNextToDo
        ? 'active'
        : 'todo'
    const isWarmup = set.setType === 'warmup'
    const lastSetSummary =
      showLastSetColumn && templateSetHistory
        ? getLastSetSummary(templateSetHistory, historyKeys[exerciseIndex], set.setIndex)
        : null
    const trackingKind = getExerciseTrackingKind({
      name: exercise.exerciseName,
      equipment: exercise.equipment ?? null,
      tracking_mode: exercise.trackingMode,
    })
    const showAddedLoad = addedLoadColumn.isVisible(exerciseIndex)
    const isHoldCapable = isHoldCapableExercise({
      name: exercise.exerciseName,
      equipment: exercise.equipment ?? null,
      tracking_mode: exercise.trackingMode,
    })
    const fieldCount =
      getSetPerformanceColumnLabels(trackingKind, showAddedLoad).length + (rpeEnabled ? 1 : 0)
    const validateLabel = isHoldCapable
      ? `Démarrer le maintien, série ${setIndex + 1} — ${exercise.exerciseName}`
      : `Valider la série ${setIndex + 1} — ${exercise.exerciseName}`
    const handleValidate = () =>
      isHoldCapable
        ? onStartHold(exerciseIndex, setIndex)
        : handleCompleteStep(exerciseIndex, setIndex)

    const targetHints = formatSetTargetHints(set)
    const hasColumnHints = Boolean(targetHints.reps || targetHints.weight)
    const prescriptionExtras =
      targetHints.extras.length > 0 ? (
        <SetPrescriptionExtras
          key={`${exerciseIndex}-${setIndex}-prescription`}
          extras={targetHints.extras}
          className={cn('-mt-1 pr-1', isCompleted && 'opacity-60')}
        />
      ) : null

    return [
      <div
        key={`${exerciseIndex}-${setIndex}`}
        data-circuit-step-key={`${exerciseIndex}:${setIndex}`}
        className={cn(
          '-mx-2 grid items-center gap-1.5 rounded-xl px-2 py-1.5 text-center text-base transition-colors duration-300',
          rowState === 'done' && 'bg-sage/10',
          rowState === 'active' && 'shadow-[0_0_0_2px_var(--accent-ui)]',
          hasColumnHints && 'pb-4',
        )}
        style={{
          gridTemplateColumns: buildSetGridTemplate({ showLastSetColumn, fieldCount }),
        }}
      >
        <button
          type="button"
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full bg-surface2 font-data text-[13px] font-bold transition-colors',
            // Disque de 32 px (colonne #), zone tactile de 44 px.
            "relative before:absolute before:-inset-1.5 before:rounded-full before:content-['']",
            isWarmup ? 'text-flame' : 'text-text2',
          )}
          aria-label={`Options série ${setIndex + 1}`}
          onClick={() => setSetOptions({ exerciseIndex, setIndex })}
        >
          {isWarmup ? 'É' : setIndex + 1}
        </button>

        {showLastSetColumn ? (
          <div className="min-w-0">
            <LastSetPerformanceHint
              summary={lastSetSummary}
              className="text-[13px] text-text3"
            />
          </div>
        ) : null}

        <SetPerformanceInputs
          kind={trackingKind}
          addedLoad={showAddedLoad}
          variant="inline"
          rowState={rowState}
          setNumber={setIndex + 1}
          values={{
            weightKg: set.weightKg,
            reps: set.reps,
            durationSeconds: set.durationSeconds,
          }}
          hints={{ weightKg: targetHints.weight, reps: targetHints.reps }}
          disabled={isCompleted}
          onChange={(patch) => onUpdateSet(exerciseIndex, setIndex, patch)}
        />

        {rpeEnabled ? (
          <RpeSelect
            variant="inline"
            rowState={rowState}
            value={set.rpe}
            ghostTargetRpe={set.targetRpe}
            disabled={isCompleted}
            onChange={(rpe) =>
              onUpdateSet(exerciseIndex, setIndex, { rpe })
            }
          />
        ) : null}

        {isCompleted ? (
          <button
            type="button"
            className={cn(
              'flex size-9 items-center justify-center justify-self-center rounded-full bg-sage text-bg',
              'animate-in zoom-in-50 fade-in duration-200 motion-reduce:animate-none',
              SET_BUTTON_HIT_AREA,
            )}
            aria-label={`Dévalider la série ${setIndex + 1} — ${exercise.exerciseName}`}
            onClick={() => onUncompleteStep(exerciseIndex, setIndex)}
          >
            <Check className="size-[18px]" strokeWidth={2.5} />
          </button>
        ) : isNextToDo ? (
          <button
            type="button"
            className="flex size-11 items-center justify-center rounded-full bg-cta text-cta-fg"
            aria-label={validateLabel}
            onClick={handleValidate}
          >
            <Check className="size-5" strokeWidth={2.5} />
          </button>
        ) : (
          <button
            type="button"
            className={cn(
              'size-9 justify-self-center rounded-full border-[1.5px] border-line-strong',
              SET_BUTTON_HIT_AREA,
            )}
            aria-label={validateLabel}
            onClick={handleValidate}
          />
        )}
      </div>,
      prescriptionExtras,
      rowState === 'active' ? (
        <SetQuickAdjust
          key={`${exerciseIndex}-${setIndex}-quick-adjust`}
          kind={trackingKind}
          addedLoad={showAddedLoad}
          setNumber={setIndex + 1}
          values={{ weightKg: set.weightKg, reps: set.reps }}
          onChange={(patch) => onUpdateSet(exerciseIndex, setIndex, patch)}
          className="-mt-1"
        />
      ) : null,
    ]
  }

  return (
    <>
      <SortableExerciseList
        exercises={exercises}
        activeIndex={activeExerciseIndex}
        onSelect={onSelectExercise}
        onReorder={onReorderExercises}
        onRemove={onRemoveExercise}
        onReplace={onReplaceExercise}
        onSwapEquipment={onSwapEquipment}
        onEditInstance={onEditInstance}
        onApplySupersetMembership={onApplySupersetMembership}
        onRemoveFromSuperset={onRemoveFromSuperset}
        onOpenReorder={() => setReorderOpen(true)}
        pickerContext="active"
        pickerReturnTo={{ to: '/app/workout/active' }}
        onViewStats={(index) => {
          const exercise = exercises[index]
          if (!exercise) {
            return
          }

          setStatsExercise({
            exerciseId: exercise.exerciseId,
            exerciseName: exercise.exerciseName,
            exerciseNameFr: exercise.exerciseNameFr,
            muscleGroup: exercise.muscleGroup,
            equipment: exercise.equipment,
          })
        }}
        onViewDetails={(index) => {
          const exercise = exercises[index]
          if (!exercise) {
            return
          }

          setDetailExercise(exercise)
        }}
        addedLoadAction={addedLoadColumn.actionFor}
        onToggleAddedLoad={handleToggleAddedLoad}
        onAddSet={onAddPlannedSet}
        showSetCount={false}
        dragEnabled={false}
        showDeleteButton={false}
        appearance="workout"
        onAddWarmupSet={handleAddWarmupSet}
        onOpenCoachOverlay={(index) => {
          const exercise = exercises[index]
          if (exercise) {
            setCoachExercise(exercise)
          }
        }}
        renderBelowTitle={(index) => {
          const exercise = exercises[index]
          if (!exercise) {
            return null
          }

          const exerciseComplete = exercise.sets.every((set) => Boolean(set.completedAt))
          if (exerciseComplete) {
            return null
          }

          return (
            <EventBoundary
              className="flex min-h-8 items-center gap-1 rounded-2xl border border-line-strong px-2.5"
            >
              <Label
                htmlFor={`rest-${lineKeyOf(exercise, index)}`}
                className="shrink-0 text-xs font-semibold text-text2"
              >
                Repos
              </Label>
              <RestSecondsInput
                id={`rest-${lineKeyOf(exercise, index)}`}
                value={exercise.defaultRestSeconds ?? 90}
                onCommit={(seconds) => onUpdateExerciseRest(index, seconds)}
                className="h-6 w-9 min-w-0 rounded-none border-0 bg-transparent p-0 text-center font-data text-xs font-semibold text-text2 shadow-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus focus-visible:ring-0 md:text-xs [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [appearance:textfield]"
              />
              <span className="text-xs font-semibold text-text2">s</span>
            </EventBoundary>
          )
        }}
        renderCollapsedSummary={(index) => {
          const exercise = exercises[index]
          if (!exercise) {
            return null
          }

          return formatActiveExerciseCollapsedSummary(exercise.sets, {
            exerciseName: exercise.exerciseName,
            equipment: exercise.equipment,
            muscleGroup: exercise.muscleGroup,
            trackingMode: exercise.trackingMode,
          })
        }}
        renderSetsContent={(index) => {
          const exercise = exercises[index]
          if (!exercise) {
            return null
          }

          const trackingKind = getExerciseTrackingKind({
            name: exercise.exerciseName,
            equipment: exercise.equipment ?? null,
            tracking_mode: exercise.trackingMode,
          })
          const columnLabels = getSetPerformanceColumnLabels(
            trackingKind,
            addedLoadColumn.isVisible(index),
          )
          const performanceColumnCount = columnLabels.length
          const plateSetIndex = plateCalculatorSetIndex(index)
          const canGenerateWarmup =
            onGenerateWarmup != null &&
            isWarmupGeneratorEligible({
              name: exercise.exerciseName,
              equipment: exercise.equipment ?? null,
              tracking_mode: exercise.trackingMode,
            }) &&
            exercise.sets.some((set) => isWorkingSet(set)) &&
            !exercise.sets.some((set) => isWorkingSet(set) && set.completedAt)

          return (
            <div className="flex w-full flex-col gap-3">
              {exercise.prescribedSummary || exercise.prescribedExerciseId ? (
                <p className="text-[13px] text-text2" data-testid="exercise-prescribed-target">
                  {exercise.prescribedExerciseId
                    ? `Remplace l'exercice prévu${
                        deviationReasonLabel(exercise.deviationReason)
                          ? ` (${deviationReasonLabel(exercise.deviationReason)!.toLowerCase()})`
                          : ''
                      }`
                    : null}
                  {exercise.prescribedExerciseId && exercise.prescribedSummary ? ' · ' : null}
                  {exercise.prescribedSummary ? `Prévu ${exercise.prescribedSummary}` : null}
                </p>
              ) : null}
              {exercise.notes ? (
                <p
                  className="whitespace-pre-line rounded-xl bg-surface2 px-3 py-2 text-[13px] leading-snug text-text2"
                  data-testid="exercise-template-notes"
                >
                  {exercise.notes}
                </p>
              ) : null}
              <ExerciseOverloadHint
                compact
                className="rounded-xl bg-surface2 px-3 py-2 text-[13px] leading-snug text-text2"
                bodyWeightKg={bodyWeightKg}
                rpeEnabled={rpeEnabled}
                hidden={overloadHintsHandled?.has(lineKeyOf(exercise, index)) ?? false}
                exercise={{
                  id: exercise.exerciseId,
                  name: exercise.exerciseName,
                  equipment: exercise.equipment ?? null,
                  muscle_group: exercise.muscleGroup ?? null,
                  tracking_mode: exercise.trackingMode ?? null,
                }}
                overloadGate={
                  overloadGate
                    ? {
                        isPremium: overloadGate.isPremium,
                        isFreeExerciseOfDay:
                          overloadGate.dailyExerciseId ===
                          exerciseInstanceKey(exercise.exerciseId, exercise.equipment),
                        isFreeQuotaAvailable: overloadGate.isFreeQuotaAvailable,
                      }
                    : undefined
                }
                onDismiss={() => onDismissOverloadHint?.(lineKeyOf(exercise, index))}
                onApply={
                  onApplyOverloadSuggestion
                    ? (suggestion) => onApplyOverloadSuggestion(index, suggestion)
                    : undefined
                }
              />
              {canGenerateWarmup ? (
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  className="self-start"
                  data-testid="generate-warmup"
                  onClick={() => onGenerateWarmup?.(index)}
                >
                  <Flame className="size-4 text-flame" aria-hidden />
                  Générer l&apos;échauffement
                </Button>
              ) : null}
              <div
                className="grid w-full gap-1.5 text-center text-xs font-semibold text-text3"
                style={{
                  gridTemplateColumns: buildSetGridTemplate({
                    showLastSetColumn,
                    fieldCount: performanceColumnCount + (rpeEnabled ? 1 : 0),
                  }),
                }}
              >
                <span>#</span>
                {showLastSetColumn ? <span>Préc.</span> : null}
                {columnLabels.map((label) =>
                  label === 'kg' && plateSetIndex != null ? (
                    <button
                      key={label}
                      type="button"
                      className={cn(
                        'mx-auto inline-flex items-center rounded-full bg-surface2 py-0.5 text-text2 outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
                        // Avec la colonne RPE, la place manque sur les petits écrans.
                        rpeEnabled ? 'gap-0.5 px-1' : 'gap-1 px-2',
                      )}
                      aria-label="kg : calculateur de disques"
                      data-testid="plate-calculator-open"
                      onClick={() => setPlateTarget({ exerciseIndex: index, setIndex: plateSetIndex })}
                    >
                      kg
                      <Calculator className="size-3.5" strokeWidth={2} aria-hidden />
                    </button>
                  ) : (
                    <span key={label} className="capitalize">
                      {label}
                    </span>
                  ),
                )}
                {rpeEnabled ? <span>RPE</span> : null}
                <span aria-hidden className="sr-only">
                  Valider
                </span>
              </div>
              {exercise.sets.map((set) => renderSetRow(index, set.setIndex))}
            </div>
          )
        }}
      />

      <ExerciseStatsDrawer
        open={statsExercise != null}
        onOpenChange={(open) => {
          if (!open) {
            setStatsExercise(null)
          }
        }}
        exercise={statsExercise}
      />

      <ExerciseDetailDrawer
        open={detailExercise != null}
        onOpenChange={(open) => {
          if (!open) {
            setDetailExercise(null)
          }
        }}
        exercise={detailExercise}
      />

      <CoachExerciseDrawer
        open={coachExercise != null}
        onOpenChange={(open) => {
          if (!open) {
            setCoachExercise(null)
          }
        }}
        exercise={coachExercise}
      />

      <ExerciseReorderDrawer
        open={reorderOpen}
        onOpenChange={setReorderOpen}
        exercises={exercises}
        onReorder={onReorderExercises}
      />

      <ActiveSetOptionsDrawer
        open={setOptions != null}
        onOpenChange={(open) => {
          if (!open) {
            setSetOptions(null)
          }
        }}
        exercise={selectedExercise}
        exerciseIndex={setOptions?.exerciseIndex ?? null}
        selectedSetIndex={setOptions?.setIndex ?? null}
        onDeleteSet={onDeleteSet}
        onReorderSets={onReorderSets}
        onUpdateSetType={(exerciseIndex, setIndex, setType) =>
          onUpdateSet(exerciseIndex, setIndex, { setType })
        }
      />

      <PlateCalculatorDrawer
        open={plateTarget != null}
        weightKg={plateSet?.weightKg}
        reps={plateSet?.reps}
        exerciseName={plateExercise?.exerciseNameFr ?? plateExercise?.exerciseName ?? null}
        onOpenChange={(open) => {
          if (!open) {
            setPlateTarget(null)
          }
        }}
        onApply={(weightKg) => {
          if (plateTarget) {
            onUpdateSet(plateTarget.exerciseIndex, plateTarget.setIndex, { weightKg })
          }
        }}
      />

      <RpeDrawer
        open={pendingRpeStep != null}
        value={pendingRpeSet?.rpe}
        exerciseName={pendingRpeExercise?.exerciseName ?? null}
        onOpenChange={handlePendingRpeClose}
        onSelect={handlePendingRpeSelect}
      />
    </>
  )
}
