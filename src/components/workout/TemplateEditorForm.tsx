import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Play, Save } from 'lucide-react'

import { ExerciseDetailDrawer } from '@/components/workout/ExerciseDetailDrawer'
import { ExerciseInstanceEditSheet } from '@/components/workout/ExerciseInstanceEditSheet'
import { ExercisePicker } from '@/components/workout/ExercisePicker'
import { launchExercisePickerPage } from '@/lib/workout/exercise-picker-session'
import { ExerciseReorderDrawer } from '@/components/workout/ExerciseReorderDrawer'
import { SortableExerciseList } from '@/components/workout/SortableExerciseList'
import { Pill } from '@/design-system'
import { clearAddedLoad, useAddedLoadColumn } from '@/hooks/useAddedLoadColumn'
import { useExercisePickerConsumer } from '@/hooks/useExercisePickerConsumer'
import {
  ExerciseStatsDrawer,
  type ExerciseStatsDrawerTarget,
} from '@/components/stats/ExerciseStatsDrawer'
import { TemplateEditorMenu } from '@/components/workout/TemplateEditorMenu'
import { TemplateExerciseSetsEditor } from '@/components/workout/TemplateExerciseSetsEditor'
import { Button } from '@/components/ui/button'
import { FeedbackMessage } from '@/components/ui/feedback-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  applyEmomGroupMembership,
  cleanupEmomGroupAfterRemoval,
  compactEmomGroupBlocks,
  removeExerciseFromEmomGroup,
} from '@/lib/workout/exercise-emom-group'
import {
  applySupersetMembership,
  cleanupSupersetAfterRemoval,
  compactSupersetBlocks,
  removeExerciseFromSuperset,
} from '@/lib/workout/exercise-superset'
import {
  createTemplateSet,
  exerciseToDraft,
  exerciseToEmomDraft,
  inheritSetValues,
  type TemplateExerciseDraft,
} from '@/hooks/useWorkoutTemplates'
import { useMyProfile } from '@/hooks/useProfile'
import { useAllExercises } from '@/hooks/useExercises'
import { toast } from 'sonner'

import {
  defaultLineEquipment,
  normalizeInstanceEquipment,
  resolveCatalogExerciseForEquipment,
} from '@/lib/workout/exercise-instance-key'
import {
  DUPLICATE_LINE_TOAST,
  ensureLineKeys,
  hasDuplicateInstance,
} from '@/lib/workout/line-key'
import type { Exercise } from '@/lib/graphql/operations'
import type {
  ExercisePickerReturnTo,
  PickedExercise,
} from '@/lib/workout/exercise-picker-session'
import type { ActiveExerciseEntry } from '@/lib/workout/active-store'
import {
  replaceTemplateExercise,
  setTemplateExerciseEquipment,
  setTemplateExerciseTrackingMode,
  type ReplaceExerciseSelection,
} from '@/lib/workout/replace-exercise'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'
import { historyLineKeys } from '@/lib/workout/template-set-history'
import {
  forgetTemplateEditorExercises,
  recallTemplateEditorExercises,
  rememberTemplateEditorExercises,
} from '@/lib/workout/template-editor-exercise-cache'
import {
  DEFAULT_EMOM_INTERVAL_SECONDS,
  DEFAULT_SESSION_MODE,
  type SessionMode,
} from '@/lib/workout/session-mode'
import { countLabel } from '@/lib/i18n/plural'
import { describeActionError } from '@/lib/ui/query-error'

export type TemplateEditorSessionConfig = {
  sessionMode: SessionMode
  emomIntervalSeconds: number
  emomTotalMinutes: number
}

export type TemplateEditorFormHandle = {
  save: () => Promise<boolean>
}

type TemplateEditorFormProps = {
  templateId?: string
  shareToken?: string | null
  initialName?: string
  initialFolderName?: string | null
  initialExercises?: TemplateExerciseDraft[]
  initialSessionMode?: SessionMode
  initialEmomIntervalSeconds?: number
  initialEmomTotalMinutes?: number
  isSaving?: boolean
  hidePrimaryActions?: boolean
  /** `wide` : éditeur coach desktop (champs libellés, en-tête non collant). */
  variant?: 'default' | 'wide'
  /** Notifié à chaque changement de la liste d'exercices (ex. schéma musculaire). */
  onExercisesChange?: (exercises: TemplateExerciseDraft[]) => void
  pickerReturnTo?: ExercisePickerReturnTo
  onDeleted?: () => void
  onSave: (
    name: string,
    exercises: TemplateExerciseDraft[],
    folderName: string | null,
    config: TemplateEditorSessionConfig,
  ) => Promise<void>
  onStart?: (
    name: string,
    exercises: TemplateExerciseDraft[],
    folderName: string | null,
    config: TemplateEditorSessionConfig,
  ) => Promise<void>
}

export const TemplateEditorForm = forwardRef<
  TemplateEditorFormHandle,
  TemplateEditorFormProps
>(function TemplateEditorForm(
  {
  templateId,
  shareToken = null,
  initialName = '',
  initialFolderName = null,
  initialExercises = [],
  initialSessionMode = DEFAULT_SESSION_MODE,
  initialEmomIntervalSeconds = DEFAULT_EMOM_INTERVAL_SECONDS,
  initialEmomTotalMinutes = 12,
  isSaving = false,
  hidePrimaryActions = false,
  variant = 'default',
  onExercisesChange,
  pickerReturnTo,
  onDeleted,
  onSave,
  onStart,
},
  ref,
) {
  const navigate = useNavigate()
  const { data: exerciseCatalog = [] } = useAllExercises()
  const { data: profile } = useMyProfile()
  const rpeEnabled = profile?.rpe_enabled ?? false
  const [name, setName] = useState(initialName)
  const [folderName, setFolderName] = useState(initialFolderName ?? '')
  const [sessionMode] = useState<SessionMode>(initialSessionMode)
  const [emomIntervalSeconds, setEmomIntervalSeconds] = useState(
    String(initialEmomIntervalSeconds),
  )
  const [emomTotalMinutes, setEmomTotalMinutes] = useState(String(initialEmomTotalMinutes))
  const [exercises, setExercises] = useState<TemplateExerciseDraft[]>(() => {
    if (templateId) {
      const cached = recallTemplateEditorExercises(templateId)
      if (cached) {
        return ensureLineKeys(cached)
      }
    }

    return ensureLineKeys(initialExercises)
  })
  const [activeIndex, setActiveIndex] = useState(0)
  const [reorderOpen, setReorderOpen] = useState(false)
  const [instanceEditIndex, setInstanceEditIndex] = useState<number | null>(null)
  const [detailExercise, setDetailExercise] = useState<ActiveExerciseEntry | null>(null)
  const [statsExercise, setStatsExercise] = useState<ExerciseStatsDrawerTarget | null>(
    null,
  )
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const exercisesSyncedForRef = useRef<string | null>(null)
  const isEmom = sessionMode === 'emom'
  const isWide = variant === 'wide'
  const templateHasTargetRpe = exercises.some((exercise) =>
    exercise.sets.some((set) => set.targetRpe != null),
  )

  useEffect(() => {
    setName(initialName)
    setFolderName(initialFolderName ?? '')
    setEmomIntervalSeconds(String(initialEmomIntervalSeconds))
    setEmomTotalMinutes(String(initialEmomTotalMinutes))
  }, [
    initialName,
    initialFolderName,
    initialEmomIntervalSeconds,
    initialEmomTotalMinutes,
  ])

  useEffect(() => {
    onExercisesChange?.(exercises)
  }, [exercises, onExercisesChange])

  const addedLoadColumn = useAddedLoadColumn(exercises)
  const historyKeys = useMemo(() => historyLineKeys(exercises), [exercises])

  const activeEntries: ActiveExerciseEntry[] = useMemo(
    () => templateExercisesToActive(exercises, sessionMode),
    [exercises, sessionMode],
  )

  function buildSessionConfig(): TemplateEditorSessionConfig {
    const intervalSeconds = Number.parseInt(emomIntervalSeconds, 10)
    const totalMinutes = Number.parseInt(emomTotalMinutes, 10)

    if (sessionMode === 'emom') {
      if (!Number.isFinite(totalMinutes) || totalMinutes < 1) {
        throw new Error('Indiquez une durée EMOM valide (au moins 1 minute).')
      }

      if (!Number.isFinite(intervalSeconds) || intervalSeconds < 1) {
        throw new Error('Indiquez un intervalle EMOM valide (au moins 1 seconde).')
      }
    }

    return {
      sessionMode,
      emomIntervalSeconds: intervalSeconds || DEFAULT_EMOM_INTERVAL_SECONDS,
      emomTotalMinutes: totalMinutes || 12,
    }
  }

  function appendExerciseDraft(current: TemplateExerciseDraft[], exercise: PickedExercise) {
    // Même mouvement plusieurs fois autorisé (ex. Squat barre + Squat haltères).
    const lineEquipment = exercise.equipment ?? defaultLineEquipment(exercise)
    if (hasDuplicateInstance(current, exercise.id, lineEquipment)) {
      toast(DUPLICATE_LINE_TOAST)
    }

    return [
      ...current,
      isEmom ? exerciseToEmomDraft(exercise) : exerciseToDraft(exercise),
    ]
  }

  function handleAddExercises(exercisesToAdd: PickedExercise[]) {
    if (exercisesToAdd.length === 0) {
      return
    }

    exercisesSyncedForRef.current = templateId ?? '__new__'
    setExercises((current) => {
      let next = current
      for (const exercise of exercisesToAdd) {
        next = appendExerciseDraft(next, exercise)
      }

      if (next.length !== current.length) {
        setActiveIndex(next.length - 1)
      }

      if (templateId) {
        rememberTemplateEditorExercises(templateId, next)
      }

      return next
    })
  }

  function handleAddExercise(exercise: PickedExercise) {
    handleAddExercises([exercise])
  }

  function handleReorder(from: number, to: number) {
    const next = [...exercises]
    const [moved] = next.splice(from, 1)
    if (!moved) {
      return
    }
    next.splice(to, 0, moved)
    const compacted = isEmom ? compactEmomGroupBlocks(next) : compactSupersetBlocks(next)
    setExercises(compacted)

    if (activeIndex === from) {
      setActiveIndex(to)
    } else if (from < activeIndex && to >= activeIndex) {
      setActiveIndex(activeIndex - 1)
    } else if (from > activeIndex && to <= activeIndex) {
      setActiveIndex(activeIndex + 1)
    }
  }

  function handleRemove(index: number) {
    const next = isEmom
      ? cleanupEmomGroupAfterRemoval(
          exercises.filter((_, itemIndex) => itemIndex !== index),
        )
      : cleanupSupersetAfterRemoval(
          exercises.filter((_, itemIndex) => itemIndex !== index),
        )
    setExercises(next)
    setActiveIndex(Math.min(activeIndex, Math.max(next.length - 1, 0)))
  }

  function handleSwapEquipment(
    index: number,
    equipment: string,
    catalog?: ReplaceExerciseSelection,
  ) {
    if (hasDuplicateInstance(exercises, catalog?.id ?? exercises[index]?.exerciseId ?? '', equipment, index)) {
      toast(DUPLICATE_LINE_TOAST)
    }
    setExercises((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? setTemplateExerciseEquipment(item, equipment, catalog)
          : item,
      ),
    )
  }

  function handleTrackingModeChange(index: number, trackingMode: string) {
    setExercises((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? setTemplateExerciseTrackingMode(item, trackingMode)
          : item,
      ),
    )
  }

  function handleReplace(index: number, exercise: Exercise) {
    const lineEquipment = exercise.equipment ?? defaultLineEquipment(exercise)
    const current = exercises[index]
    if (
      current &&
      current.exerciseId === exercise.id &&
      normalizeInstanceEquipment(current.equipment) === normalizeInstanceEquipment(lineEquipment)
    ) {
      return
    }
    if (hasDuplicateInstance(exercises, exercise.id, lineEquipment, index)) {
      toast(DUPLICATE_LINE_TOAST)
    }

    setExercises((items) =>
      items.map((item, itemIndex) =>
        itemIndex === index
          ? replaceTemplateExercise(item, { ...exercise, equipment: lineEquipment })
          : item,
      ),
    )
  }

  useExercisePickerConsumer({
    onAdd: handleAddExercise,
    onAdds: handleAddExercises,
    onReplace: handleReplace,
  })

  useEffect(() => {
    const syncKey = templateId ?? '__new__'

    if (exercisesSyncedForRef.current === syncKey) {
      return
    }

    if (templateId && recallTemplateEditorExercises(templateId)) {
      exercisesSyncedForRef.current = syncKey
      return
    }

    exercisesSyncedForRef.current = syncKey
    setExercises(ensureLineKeys(initialExercises))
    setActiveIndex((current) => Math.min(current, Math.max(initialExercises.length - 1, 0)))
  }, [templateId, initialExercises])

  useEffect(() => {
    if (!templateId) {
      return
    }

    rememberTemplateEditorExercises(templateId, exercises)
  }, [exercises, templateId])

  function handleAddSet(exerciseIndex: number) {
    setExercises((current) =>
      current.map((exercise, index) => {
        if (index !== exerciseIndex) {
          return exercise
        }

        const inherited = inheritSetValues(exercise.sets)
        return {
          ...exercise,
          sets: [
            ...exercise.sets,
            createTemplateSet(
              exercise.sets.length,
              exercise.defaultRestSeconds,
              inherited,
            ),
          ],
        }
      }),
    )
  }

  function handleApplySupersetMembership(anchorIndex: number, partnerIndices: number[]) {
    setExercises((current) => applySupersetMembership(current, anchorIndex, partnerIndices))
  }

  function handleRemoveFromSuperset(index: number) {
    setExercises((current) => removeExerciseFromSuperset(current, index))
  }

  function handleApplyEmomGroupMembership(anchorIndex: number, partnerIndices: number[]) {
    setExercises((current) => applyEmomGroupMembership(current, anchorIndex, partnerIndices))
  }

  function handleRemoveFromEmomGroup(index: number) {
    setExercises((current) => removeExerciseFromEmomGroup(current, index))
  }

  function handleUpdateExercise(index: number, exercise: TemplateExerciseDraft) {
    setExercises((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? exercise : item)),
    )
  }

  function handleToggleAddedLoad(index: number, visible: boolean) {
    addedLoadColumn.setOpened(index, visible)
    const exercise = exercises[index]
    if (!visible && exercise) {
      handleUpdateExercise(index, { ...exercise, sets: clearAddedLoad(exercise.sets) })
    }
  }

  function handleUpdateTargetReps(index: number, rawValue: string) {
    const targetReps = rawValue.trim() === '' ? null : Number.parseInt(rawValue, 10)
    setExercises((current) =>
      current.map((exercise, itemIndex) =>
        itemIndex === index
          ? { ...exercise, targetReps: Number.isFinite(targetReps) ? targetReps : null }
          : exercise,
      ),
    )
  }

  function handleUpdateTargetWeight(index: number, rawValue: string) {
    const targetWeightKg =
      rawValue.trim() === '' ? null : Number.parseFloat(rawValue.replace(',', '.'))
    setExercises((current) =>
      current.map((exercise, itemIndex) =>
        itemIndex === index
          ? {
              ...exercise,
              targetWeightKg:
                targetWeightKg != null && Number.isFinite(targetWeightKg) && targetWeightKg >= 0
                  ? targetWeightKg
                  : null,
            }
          : exercise,
      ),
    )
  }

  async function handleSave() {
    setError(null)
    setMessage(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Indiquez un nom pour la séance.')
      return false
    }

    try {
      await onSave(trimmedName, exercises, folderName.trim() || null, buildSessionConfig())
      if (templateId) {
        forgetTemplateEditorExercises(templateId)
      }
      setMessage('Séance sauvegardée.')
      return true
    } catch (saveError) {
      setError(
        describeActionError(saveError, 'Impossible de sauvegarder la séance.'),
      )
      return false
    }
  }

  useImperativeHandle(ref, () => ({
    save: handleSave,
  }))

  async function handleStart() {
    if (!onStart) {
      return
    }

    setError(null)
    setMessage(null)

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Indiquez un nom pour la séance.')
      return
    }
    if (exercises.length === 0) {
      setError('Ajoutez au moins un exercice.')
      return
    }

    try {
      await onStart(trimmedName, exercises, folderName.trim() || null, buildSessionConfig())
    } catch (startError) {
      setError(
        describeActionError(startError, 'Impossible de démarrer la séance.'),
      )
    }
  }

  return (
    <div className="space-y-4">
      <div
        className={
          isWide
            ? 'space-y-4 rounded-[20px] border border-line bg-surface p-5'
            : 'sticky top-0 z-10 space-y-4 rounded-[20px] bg-surface p-5'
        }
      >
        {isWide ? (
          <Label htmlFor="templateName" className="text-xs font-semibold text-text2">
            Nom du modèle
          </Label>
        ) : null}
        <div className="flex items-center gap-2">
          <Input
            id="templateName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nom de la séance"
            aria-label="Nom du modèle"
            className={
              isWide
                ? 'h-12 min-w-0 flex-1 text-lg font-bold'
                : 'h-10 min-w-0 flex-1 border-0 bg-transparent px-1 text-xl font-bold focus-visible:ring-0'
            }
          />
          {templateId ? (
            <TemplateEditorMenu
              templateId={templateId}
              title={name}
              shareToken={shareToken}
              onDeleted={onDeleted}
            />
          ) : null}
        </div>
        <div className={isWide ? 'grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]' : 'space-y-4'}>
          <div className="space-y-2">
            {isWide ? (
              <Label htmlFor="templateFolder" className="text-xs font-semibold text-text2">
                Dossier
              </Label>
            ) : null}
            <Input
              id="templateFolder"
              value={folderName}
              onChange={(event) => setFolderName(event.target.value)}
              placeholder="Dossier (optionnel)"
              className="h-11 text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label className={isWide ? 'text-xs font-semibold text-text2' : undefined}>
              Type de séance
            </Label>
            <Pill tone={isEmom ? 'purple' : 'secondary'}>
              {isEmom ? 'EMOM' : 'Circuit'}
            </Pill>
          </div>
        </div>
        {isEmom ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="templateEmomTotalMinutes">Durée totale (minutes)</Label>
              <Input
                id="templateEmomTotalMinutes"
                type="number"
                min={1}
                inputMode="numeric"
                value={emomTotalMinutes}
                onChange={(event) => setEmomTotalMinutes(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="templateEmomIntervalSeconds">Intervalle (secondes)</Label>
              <Input
                id="templateEmomIntervalSeconds"
                type="number"
                min={1}
                inputMode="numeric"
                value={emomIntervalSeconds}
                onChange={(event) => setEmomIntervalSeconds(event.target.value)}
              />
            </div>
          </div>
        ) : null}
        {hidePrimaryActions ? null : (
        <div className="grid gap-2">
          <Button
            variant="pill"
            onClick={() => void handleSave()}
            disabled={isSaving}
          >
            <Save className="size-4" />
            {isSaving ? 'Sauvegarde…' : 'Sauvegarder'}
          </Button>
          {onStart ? (
            <Button
              variant="soft"
              onClick={() => void handleStart()}
              disabled={isSaving}
            >
              <Play className="size-4" />
              Démarrer
            </Button>
          ) : null}
        </div>
        )}
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Exercices</h2>
            <p className="text-sm text-text2">
              {countLabel(exercises.length, 'exercice')}
              {isEmom ? ' · rotation par minute' : ''}
            </p>
          </div>
          <ExercisePicker
            presentLines={exercises.map((item) => ({
              exerciseId: item.exerciseId,
              equipment: item.equipment,
            }))}
            mode="add"
            context="template"
            templateId={templateId}
            returnTo={
              pickerReturnTo ?? {
                to: '/app/sessions/$templateId',
                params: templateId ? { templateId } : undefined,
              }
            }
          />
        </div>

        <SortableExerciseList
          exercises={activeEntries}
          activeIndex={activeIndex}
          onSelect={setActiveIndex}
          onReorder={handleReorder}
          onRemove={handleRemove}
          onReplace={handleReplace}
          onSwapEquipment={handleSwapEquipment}
          onEditInstance={(index) => setInstanceEditIndex(index)}
          onApplySupersetMembership={isEmom ? undefined : handleApplySupersetMembership}
          onRemoveFromSuperset={isEmom ? undefined : handleRemoveFromSuperset}
          onApplyEmomGroupMembership={isEmom ? handleApplyEmomGroupMembership : undefined}
          onRemoveFromEmomGroup={isEmom ? handleRemoveFromEmomGroup : undefined}
          showSetCount={false}
          dragHandle="subtle"
          showDeleteButton={false}
          appearance="workout"
          onOpenReorder={() => setReorderOpen(true)}
          onAddSet={isEmom ? undefined : handleAddSet}
          addedLoadAction={addedLoadColumn.actionFor}
          onToggleAddedLoad={isEmom ? undefined : handleToggleAddedLoad}
          pickerContext="template"
          pickerReturnTo={
            pickerReturnTo ?? {
              to: '/app/sessions/$templateId',
              params: templateId ? { templateId } : undefined,
            }
          }
          pickerTemplateId={templateId}
          onViewDetails={(index) => {
            const exercise = activeEntries[index]
            if (exercise) {
              setDetailExercise(exercise)
            }
          }}
          onViewStats={(index) => {
            const exercise = activeEntries[index]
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
          renderBelowTitle={
            isEmom
              ? (index) => (
                  <div className="flex w-full flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <Label
                        htmlFor={`target-reps-${index}`}
                        className="text-xs text-text2"
                      >
                        Reps
                      </Label>
                      <Input
                        id={`target-reps-${index}`}
                        type="number"
                        min={0}
                        inputMode="numeric"
                        placeholder="—"
                        value={exercises[index]?.targetReps ?? ''}
                        onChange={(event) =>
                          handleUpdateTargetReps(index, event.target.value)
                        }
                        className="h-8 w-20"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Label
                        htmlFor={`target-weight-${index}`}
                        className="text-xs text-text2"
                      >
                        Charge (kg)
                      </Label>
                      <Input
                        id={`target-weight-${index}`}
                        type="number"
                        min={0}
                        step={0.5}
                        inputMode="decimal"
                        placeholder="—"
                        value={exercises[index]?.targetWeightKg ?? ''}
                        onChange={(event) =>
                          handleUpdateTargetWeight(index, event.target.value)
                        }
                        className="h-8 w-24"
                      />
                    </div>
                  </div>
                )
              : undefined
          }
          renderSetsContent={
            isEmom
              ? undefined
              : (index) => (
                  <TemplateExerciseSetsEditor
                    exercise={exercises[index]!}
                    historyKey={historyKeys[index]}
                    templateId={templateId}
                    includeRpeInHistory={rpeEnabled || templateHasTargetRpe}
                    showAddedLoad={addedLoadColumn.isVisible(index)}
                    onChange={(exercise) => handleUpdateExercise(index, exercise)}
                  />
                )
          }
        />

        <ExerciseReorderDrawer
          open={reorderOpen}
          onOpenChange={setReorderOpen}
          exercises={activeEntries}
          onReorder={handleReorder}
        />
      </section>

      
      <ExerciseInstanceEditSheet
        open={instanceEditIndex != null}
        onOpenChange={(open) => {
          if (!open) {
            setInstanceEditIndex(null)
          }
        }}
        target={
          instanceEditIndex != null
            ? {
                exerciseId: exercises[instanceEditIndex]!.exerciseId,
                exerciseName: exercises[instanceEditIndex]!.exerciseName,
                exerciseNameFr: exercises[instanceEditIndex]!.exerciseNameFr,
                equipment: exercises[instanceEditIndex]!.equipment,
                trackingMode: exercises[instanceEditIndex]!.trackingMode ?? null,
                defaultRestSeconds: exercises[instanceEditIndex]!.defaultRestSeconds,
              }
            : null
        }
        onEquipmentChange={(equipment) => {
          if (instanceEditIndex == null) return
          const line = exercises[instanceEditIndex]
          if (!line) return
          const resolved = resolveCatalogExerciseForEquipment(
            line.exerciseId,
            equipment,
            exerciseCatalog,
          )
          const catalog = resolved
            ? {
                id: resolved.id,
                name: resolved.name,
                name_fr: resolved.name_fr,
                muscle_group: resolved.muscle_group,
                equipment,
                tracking_mode: resolved.tracking_mode,
              }
            : undefined
          handleSwapEquipment(instanceEditIndex, equipment, catalog)
        }}
        onTrackingModeChange={(trackingMode) => {
          if (instanceEditIndex == null) return
          handleTrackingModeChange(instanceEditIndex, trackingMode)
        }}
        onRestChange={(restSeconds) => {
          if (instanceEditIndex == null) return
          setExercises((current) =>
            current.map((item, itemIndex) =>
              itemIndex === instanceEditIndex
                ? { ...item, defaultRestSeconds: restSeconds }
                : item,
            ),
          )
        }}
        onReplace={
          instanceEditIndex != null
            ? () => {
                const replaceIndex = instanceEditIndex
                setInstanceEditIndex(null)
                launchExercisePickerPage({
                  presentLines: exercises
                    .filter((_, itemIndex) => itemIndex !== replaceIndex)
                    .map((item) => ({ exerciseId: item.exerciseId, equipment: item.equipment })),
                  mode: 'replace',
                  replaceIndex,
                  context: 'template',
                  returnTo: pickerReturnTo ?? {
                    to: '/app/sessions/$templateId',
                    params: templateId ? { templateId } : undefined,
                  },
                  templateId,
                  navigate: (options) => void navigate(options),
                })
              }
            : undefined
        }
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

      <ExerciseStatsDrawer
        open={statsExercise != null}
        onOpenChange={(open) => {
          if (!open) {
            setStatsExercise(null)
          }
        }}
        exercise={statsExercise}
      />

      {message ? <FeedbackMessage variant="success">{message}</FeedbackMessage> : null}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
})
