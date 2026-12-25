import { useRef, useState } from 'react'

import { LastSetPerformanceHint } from '@/components/workout/LastSetPerformanceHint'
import { ExerciseOverloadHint } from '@/components/workout/ExerciseOverloadHint'
import { SetOptionsDrawer } from '@/components/workout/SetOptionsDrawer'
import { QuickSetSchemeInput } from '@/components/workout/QuickSetSchemeInput'
import { RestSecondsInput } from '@/components/workout/RestSecondsInput'
import { getSetPerformanceColumnLabels } from '@/components/workout/set-performance-fields'
import { SetPerformanceInputs } from '@/components/workout/SetPerformanceInputs'
import { SetPrescriptionExtras } from '@/components/workout/SetPrescriptionExtras'
import { SetPrescriptionFields } from '@/components/workout/SetPrescriptionFields'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  reindexTemplateSets,
  type TemplateExerciseDraft,
  type TemplateSetDraft,
} from '@/hooks/useWorkoutTemplates'
import { useLastTemplateSetHistory } from '@/hooks/useLastTemplateSetHistory'
import { cn } from '@/lib/utils'
import { applyOverloadToWorkingSets } from '@/lib/workout/progressive-overload'
import { getExerciseTrackingKind } from '@/lib/workout/exercise-tracking'
import { getLastSetSummary } from '@/lib/workout/template-set-history'
import { formatSetTargetHints } from '@/lib/workout/set-prescription'

type TemplateExerciseSetsEditorProps = {
  exercise: TemplateExerciseDraft
  /** Clé d'historique de la ligne (`historyLineKeys`) : instance + rang. */
  historyKey?: string
  templateId?: string
  includeRpeInHistory?: boolean
  /** Affiche la colonne « + kg » (lest) d'un exercice au poids du corps. */
  showAddedLoad?: boolean
  onChange: (exercise: TemplateExerciseDraft) => void
}

type PropagateField = 'weightKg' | 'reps' | 'durationSeconds'

type PropagatePrompt = {
  setIndex: number
  field: PropagateField
  value: number
}

/** Cibles affichées sous leur colonne (fourchette sous reps, % 1RM sous kg). */
function columnHints(set: TemplateSetDraft) {
  const hints = formatSetTargetHints(set)
  return { weightKg: hints.weight, reps: hints.reps }
}

function hasColumnHints(set: TemplateSetDraft) {
  const hints = columnHints(set)
  return Boolean(hints.weightKg || hints.reps)
}

type FocusSnapshot = {
  setIndex: number
  field: PropagateField
  value: number | null
}

export function TemplateExerciseSetsEditor({
  exercise,
  historyKey,
  templateId,
  includeRpeInHistory = true,
  showAddedLoad = false,
  onChange,
}: TemplateExerciseSetsEditorProps) {
  const [propagatePrompt, setPropagatePrompt] = useState<PropagatePrompt | null>(
    null,
  )
  const [selectedSetIndex, setSelectedSetIndex] = useState<number | null>(null)
  const focusSnapshot = useRef<FocusSnapshot | null>(null)
  const { history: templateSetHistory } = useLastTemplateSetHistory(templateId, {
    includeRpe: includeRpeInHistory,
  })
  const showLastColumn = Boolean(templateId)

  function updateSets(nextSets: TemplateSetDraft[]) {
    onChange({ ...exercise, sets: nextSets })
  }

  function updateSet(index: number, patch: Partial<TemplateSetDraft>) {
    updateSets(
      exercise.sets.map((set, setIndex) =>
        setIndex === index ? { ...set, ...patch } : set,
      ),
    )
  }

  function handleDefaultRestChange(value: number) {
    const next = Math.max(0, value)
    onChange({
      ...exercise,
      defaultRestSeconds: next,
      sets: exercise.sets.map((set) =>
        set.usesGlobalRest ? { ...set, restSeconds: next } : set,
      ),
    })
  }

  function handleRemoveSet(setIndex: number) {
    setPropagatePrompt(null)
    if (exercise.sets.length <= 1) {
      return
    }

    updateSets(
      reindexTemplateSets(
        exercise.sets.filter((set) => set.setIndex !== setIndex),
      ),
    )
  }

  function handleReorderSets(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) {
      return
    }

    const sets = [...exercise.sets]
    const [moved] = sets.splice(fromIndex, 1)
    if (!moved) {
      return
    }

    sets.splice(toIndex, 0, moved)
    updateSets(reindexTemplateSets(sets))
  }

  function handleUpdateSetType(
    setIndex: number,
    setType: NonNullable<TemplateSetDraft['setType']>,
  ) {
    updateSets(
      exercise.sets.map((set) =>
        set.setIndex === setIndex ? { ...set, setType } : set,
      ),
    )
  }

  function handleFieldFocus(
    setIndex: number,
    field: PropagateField,
    value: number | null,
  ) {
    focusSnapshot.current = { setIndex, field, value }
    if (propagatePrompt?.setIndex === setIndex && propagatePrompt.field === field) {
      return
    }
    setPropagatePrompt(null)
  }

  function handleFieldBlur(
    setIndex: number,
    field: PropagateField,
    value: number | null,
  ) {
    const snapshot = focusSnapshot.current
    focusSnapshot.current = null

    if (
      !snapshot ||
      snapshot.setIndex !== setIndex ||
      snapshot.field !== field ||
      snapshot.value === value
    ) {
      return
    }

    if (value == null || exercise.sets.length <= 1) {
      setPropagatePrompt(null)
      return
    }

    const othersDiffer = exercise.sets.some(
      (set, index) => index !== setIndex && set[field] !== value,
    )

    if (othersDiffer) {
      setPropagatePrompt({ setIndex, field, value })
    }
  }

  function handleApplyPropagate() {
    if (!propagatePrompt) {
      return
    }

    const { field, value } = propagatePrompt
    updateSets(
      exercise.sets.map((set) => ({
        ...set,
        [field]: value,
      })),
    )
    setPropagatePrompt(null)
  }

  function formatPropagateMessage(prompt: PropagatePrompt) {
    if (prompt.field === 'weightKg') {
      return `Appliquer ${prompt.value} kg à toutes les séries ?`
    }

    if (prompt.field === 'durationSeconds') {
      return `Appliquer ${prompt.value}s à toutes les séries ?`
    }

    return `Appliquer ${prompt.value} reps à toutes les séries ?`
  }

  const trackingKind = getExerciseTrackingKind({
    name: exercise.exerciseName,
    equipment: exercise.equipment,
    tracking_mode: exercise.trackingMode,
  })
  const columnLabels = getSetPerformanceColumnLabels(trackingKind, showAddedLoad)
  // En-tête et lignes partagent la même grille : les cibles (« 8–12 », « 72,5 % 1RM »)
  // tombent pile sous leur colonne.
  const setGridTemplate = [
    '2rem',
    showLastColumn ? 'minmax(4.25rem,0.9fr)' : null,
    ...columnLabels.map(() => 'minmax(0,1fr)'),
    includeRpeInHistory ? 'minmax(0,1fr)' : null,
    'minmax(0,1fr)',
  ]
    .filter(Boolean)
    .join(' ')

  // Charge / reps seulement : le cardio se saisit en durée ou distance.
  const quickSetsControl =
    trackingKind === 'weighted' || trackingKind === 'bodyweight' ? (
      <QuickSetSchemeInput
        id={`quick-sets-${exercise.lineKey ?? exercise.exerciseId}`}
        defaultRestSeconds={exercise.defaultRestSeconds}
        onApply={(sets) => {
          setPropagatePrompt(null)
          updateSets(sets)
        }}
      />
    ) : null

  const notesControl = (
    <div className="space-y-1">
      <Label htmlFor={`notes-${exercise.exerciseId}`} className="text-sm text-text2">
        Consignes
      </Label>
      <Textarea
        id={`notes-${exercise.exerciseId}`}
        rows={1}
        placeholder="Ex. : pause 1 s en bas, prise serrée…"
        value={exercise.notes ?? ''}
        onChange={(event) =>
          onChange({
            ...exercise,
            notes: event.target.value === '' ? null : event.target.value,
          })
        }
        className="min-h-9 text-sm"
      />
    </div>
  )

  const defaultRestControl = (
    <div className="flex w-full items-center gap-2">
      <Label htmlFor={`defaultRest-${exercise.exerciseId}`} className="shrink-0 text-sm text-text2">
        Repos par défaut
      </Label>
      <RestSecondsInput
        id={`defaultRest-${exercise.exerciseId}`}
        value={exercise.defaultRestSeconds}
        onCommit={handleDefaultRestChange}
        className="h-8"
      />
      <span className="text-xs text-text3">s</span>
    </div>
  )

  if (exercise.sets.length === 0) {
    return (
      <div className="space-y-3">
        {defaultRestControl}
        {quickSetsControl}
        {notesControl}
        <ExerciseOverloadHint
          compact
          exercise={{
            id: exercise.exerciseId,
            name: exercise.exerciseName,
            equipment: exercise.equipment,
            muscle_group: exercise.muscleGroup,
            tracking_mode: exercise.trackingMode ?? null,
          }}
          onApply={(suggestion) =>
            onChange({
              ...exercise,
              sets: applyOverloadToWorkingSets(exercise.sets, suggestion),
            })
          }
        />
        <div className="rounded-xl bg-surface2 p-4 text-center">
          <p className="text-sm text-text2">Aucune série planifiée.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {defaultRestControl}
      {quickSetsControl}
      {notesControl}
      <ExerciseOverloadHint
        compact
        exercise={{
          id: exercise.exerciseId,
          name: exercise.exerciseName,
          equipment: exercise.equipment,
          muscle_group: exercise.muscleGroup,
          tracking_mode: exercise.trackingMode ?? null,
        }}
        onApply={(suggestion) =>
          onChange({
            ...exercise,
            sets: applyOverloadToWorkingSets(exercise.sets, suggestion),
          })
        }
      />
      <div className="space-y-1.5">
        <div
          className="grid w-full gap-1.5 px-2 py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-text3"
          style={{ gridTemplateColumns: setGridTemplate }}
        >
          <span>#</span>
          {showLastColumn ? <span>Dern.</span> : null}
          {columnLabels.map((label) => (
            <span key={label}>{label}</span>
          ))}
          {includeRpeInHistory ? <span>RPE cible</span> : null}
          <span>repos</span>
        </div>
        {exercise.sets.map((set, index) => (
          <div key={set.setIndex} className="w-full space-y-1">
            <div
              className={cn(
                '-mx-2 rounded-xl px-2 py-1.5',
                hasColumnHints(set) && 'pb-4',
              )}
            >
              <div
                className="grid w-full min-w-0 items-center gap-1.5"
                style={{ gridTemplateColumns: setGridTemplate }}
              >
                <button
                  type="button"
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full bg-surface2 font-data text-[13px] font-bold',
                    set.setType === 'warmup' ? 'text-flame' : 'text-text2',
                  )}
                  aria-label={`Options série ${index + 1}`}
                  onClick={() => setSelectedSetIndex(index)}
                >
                  {set.setType === 'warmup' ? 'É' : index + 1}
                </button>
                {showLastColumn ? (
                  <div className="min-w-0">
                    <LastSetPerformanceHint
                      summary={getLastSetSummary(
                        templateSetHistory,
                        historyKey,
                        set.setIndex,
                      )}
                    />
                  </div>
                ) : null}
                <SetPerformanceInputs
                  kind={trackingKind}
                  addedLoad={showAddedLoad}
                  values={{
                    weightKg: set.weightKg,
                    reps: set.reps,
                    durationSeconds: set.durationSeconds,
                  }}
                  hints={columnHints(set)}
                  onChange={(patch) => updateSet(index, patch)}
                  onFieldFocus={(field) =>
                    handleFieldFocus(
                      index,
                      field as PropagateField,
                      field === 'durationSeconds'
                        ? (set.durationSeconds ?? null)
                        : field === 'weightKg'
                          ? set.weightKg
                          : set.reps,
                    )
                  }
                  onFieldBlur={(field, value) =>
                    handleFieldBlur(index, field as PropagateField, value)
                  }
                />
                {includeRpeInHistory ? (
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min={6}
                    max={10}
                    placeholder="—"
                    value={set.targetRpe ?? ''}
                    onChange={(event) => {
                      const raw = event.target.value.trim()
                      updateSet(index, {
                        targetRpe: raw === '' ? null : Number.parseFloat(raw),
                      })
                    }}
                    className="h-9 min-w-0 flex-1 basis-0 px-2 text-center text-sm font-data"
                    aria-label={`RPE cible série ${index + 1}`}
                  />
                ) : null}
                <Input
                  type="number"
                  inputMode="numeric"
                  value={
                    set.usesGlobalRest
                      ? exercise.defaultRestSeconds
                      : set.restSeconds
                  }
                  onChange={(event) => {
                    const value =
                      Number(event.target.value) || exercise.defaultRestSeconds
                    updateSet(index, {
                      restSeconds: value,
                      usesGlobalRest: value === exercise.defaultRestSeconds,
                    })
                  }}
                  onFocus={() => {
                    if (set.usesGlobalRest) {
                      updateSet(index, { usesGlobalRest: false })
                    }
                  }}
                  className={cn(
                    'h-9 min-w-0 flex-1 basis-0 px-2 text-center text-sm font-data',
                    set.usesGlobalRest && 'text-text3',
                  )}
                />
              </div>
            </div>
            <SetPrescriptionExtras
              extras={formatSetTargetHints(set).extras}
              className="pr-1"
            />
            {propagatePrompt?.setIndex === index ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface2 px-2.5 py-1.5 text-xs text-text2">
                <span>{formatPropagateMessage(propagatePrompt)}</span>
                <button
                  type="button"
                  className="font-semibold text-brand-accent underline-offset-2 hover:underline"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={handleApplyPropagate}
                >
                  Valider
                </button>
                <button
                  type="button"
                  className="text-text3 underline-offset-2 hover:underline"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setPropagatePrompt(null)}
                >
                  Ignorer
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <SetOptionsDrawer
        open={selectedSetIndex != null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSetIndex(null)
          }
        }}
        exerciseName={exercise.exerciseName}
        exerciseNameFr={exercise.exerciseNameFr}
        exerciseId={exercise.exerciseId}
        sets={exercise.sets}
        selectedSetIndex={selectedSetIndex}
        onDeleteSet={handleRemoveSet}
        onReorderSets={handleReorderSets}
        onUpdateSetType={handleUpdateSetType}
        renderSelectedSetExtras={(selectedIndex) => {
          const selectedSet = exercise.sets[selectedIndex]
          if (!selectedSet) {
            return null
          }
          return (
            <section className="space-y-2" aria-label="Cibles de la série">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Cibles
              </p>
              <SetPrescriptionFields
                idPrefix={`prescription-${exercise.exerciseId}-${selectedIndex}`}
                setLabel={`série ${selectedIndex + 1}`}
                value={selectedSet}
                onChange={(patch) => updateSet(selectedIndex, patch)}
              />
            </section>
          )
        }}
      />
    </div>
  )
}
