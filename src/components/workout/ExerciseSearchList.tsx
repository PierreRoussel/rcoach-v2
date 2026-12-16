import { useMemo, useState } from 'react'

import { ExerciseEquipmentChips } from '@/components/workout/ExerciseEquipmentChips'
import { QuickAddIconButton } from '@/components/ui/quick-add-icon-button'
import { exerciseSearchRowKey, formatAlreadyAddedLabel } from '@/lib/workout/exercise-search-row'
import { Pill } from '@/design-system'
import type { Exercise } from '@/lib/graphql/operations'
import {
  familyGroupMetaLabel,
  groupExercisesByFamily,
  type FamilyGroup,
} from '@/lib/workout/exercise-equipment-family'
import {
  formatEquipmentOptionsSubtitle,
} from '@/lib/workout/exercise-labels'
import {
  allInstanceEquipmentOptions,
  defaultLineEquipment,
  normalizeInstanceEquipment,
  resolveEquipmentOptions,
} from '@/lib/workout/exercise-instance-key'
import { MUSCLE_GROUP_LABELS, normalizeMuscleGroup } from '@/lib/stats/muscle-groups'
import { cn } from '@/lib/utils'

export type ExerciseQuickAddState = {
  /** `exerciseInstanceKey(id, équipement)` : un même mouvement peut apparaître avec plusieurs équipements. */
  instanceKey: string
  status: 'adding' | 'success'
} | null

function AlreadyAddedBadge({ equipments }: { equipments?: readonly string[] }) {
  const label = formatAlreadyAddedLabel(equipments)
  if (!label) {
    return null
  }
  return (
    <span data-testid="exercise-already-added" className="shrink-0">
      <Pill tone="default">{label}</Pill>
    </span>
  )
}

type ExerciseSearchListProps = {
  exercises: Exercise[]
  onSelect: (exercise: Exercise, equipment?: string) => void
  onQuickAdd?: (exercise: Exercise) => void
  quickAddState?: ExerciseQuickAddState
  emptyLabel?: string
  sectionTitle?: string
  /** Équipements déjà présents par mouvement (badge, sans exclusion). */
  presentEquipment?: ReadonlyMap<string, readonly string[]>
  /** When false, render flat rows (e.g. recent unique list). Default true. */
  groupByFamily?: boolean
  className?: string
}

function QuickAddButton({
  exercise,
  quickAddState,
  onQuickAdd,
}: {
  exercise: Exercise
  quickAddState: ExerciseQuickAddState
  onQuickAdd: (exercise: Exercise) => void
}) {
  const rowStatus =
    quickAddState?.instanceKey === exerciseSearchRowKey(exercise) ? quickAddState.status : null

  return (
    <QuickAddIconButton
      itemName={exercise.name}
      rowStatus={rowStatus}
      onQuickAdd={() => onQuickAdd(exercise)}
    />
  )
}

function FamilySearchRow({
  group,
  expanded,
  onToggle,
  onSelect,
  onQuickAdd,
  quickAddState,
  pendingQuickAdd: _pendingQuickAdd,
  onPendingQuickAdd,
  onClearPendingQuickAdd: _onClearPendingQuickAdd,
  presentEquipment,
}: {
  group: FamilyGroup
  expanded: boolean
  onToggle: () => void
  onSelect: (exercise: Exercise, equipment?: string) => void
  onQuickAdd?: (exercise: Exercise) => void
  quickAddState: ExerciseQuickAddState
  pendingQuickAdd: boolean
  onPendingQuickAdd: () => void
  onClearPendingQuickAdd: () => void
  presentEquipment?: ReadonlyMap<string, readonly string[]>
}) {
  const only = group.variants[0]!
  const isPersonal = group.variants.some((variant) => !variant.is_public)
  const equipmentOptions = allInstanceEquipmentOptions(
    group.variants.map((variant) => normalizeInstanceEquipment(variant.equipment)),
  )

  return (
    <div className="py-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={onToggle}
        >
          <div className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
            <span className="truncate">{group.baseLabel}</span>
            {isPersonal ? <Pill tone="purple">Perso</Pill> : null}
            <AlreadyAddedBadge
              equipments={group.variants.flatMap(
                (variant) => presentEquipment?.get(variant.id) ?? [],
              )}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            {familyGroupMetaLabel(group)}
          </div>
        </button>
        {onQuickAdd ? (
          <QuickAddIconButton
            itemName={group.baseLabel}
            rowStatus={null}
            onQuickAdd={() => {
              if (!expanded) {
                onToggle()
              }
              onPendingQuickAdd()
            }}
          />
        ) : null}
      </div>
      {expanded ? (
        <ExerciseEquipmentChips
          className="mt-2"
          options={equipmentOptions}
          selectedEquipment={defaultLineEquipment(only)}
          onSelect={(equipment) => {
            const variant =
              group.variants.find(
                (item) => normalizeInstanceEquipment(item.equipment) === equipment,
              ) ?? only
            onSelect(variant, equipment)
            _onClearPendingQuickAdd()
          }}
        />
      ) : null}
    </div>
  )
}

function FlatSearchRow({
  exercise,
  onSelect,
  onQuickAdd,
  quickAddState,
  presentEquipment,
}: {
  exercise: Exercise
  onSelect: (exercise: Exercise, equipment?: string) => void
  onQuickAdd?: (exercise: Exercise) => void
  quickAddState: ExerciseQuickAddState
  presentEquipment?: ReadonlyMap<string, readonly string[]>
}) {
  const [pickEquipment, setPickEquipment] = useState(false)
  const options = allInstanceEquipmentOptions(resolveEquipmentOptions(exercise))
  const muscle =
    exercise.muscle_group != null
      ? MUSCLE_GROUP_LABELS[normalizeMuscleGroup(exercise.muscle_group)]
      : null

  function confirm(equipment: string) {
    onSelect({ ...exercise, equipment }, equipment)
    setPickEquipment(false)
  }

  return (
    <div className="py-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => {
            setPickEquipment((value) => !value)
          }}
        >
          <div className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
            <span className="truncate">
              {exercise.name_fr?.trim() || exercise.name}
            </span>
            {!exercise.is_public ? <Pill tone="purple">Perso</Pill> : null}
            <AlreadyAddedBadge equipments={presentEquipment?.get(exercise.id)} />
          </div>
          <div className="text-xs text-muted-foreground">
            {[muscle, formatEquipmentOptionsSubtitle(exercise)].filter(Boolean).join(' · ') || '—'}
          </div>
        </button>
        {onQuickAdd ? (
          <QuickAddButton
            exercise={exercise}
            quickAddState={quickAddState}
            onQuickAdd={onQuickAdd}
          />
        ) : null}
      </div>
      {pickEquipment ? (
        <ExerciseEquipmentChips
          className="mt-2"
          options={options}
          selectedEquipment={defaultLineEquipment(exercise)}
          onSelect={confirm}
        />
      ) : null}
    </div>
  )
}

export function ExerciseSearchList({
  exercises,
  onSelect,
  onQuickAdd,
  quickAddState = null,
  emptyLabel = 'Aucun exercice trouvé.',
  sectionTitle,
  groupByFamily = false,
  className,
  presentEquipment,
}: ExerciseSearchListProps) {
  const groups = useMemo(
    () => (groupByFamily ? groupExercisesByFamily(exercises) : []),
    [exercises, groupByFamily],
  )
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [pendingQuickAddKey, setPendingQuickAddKey] = useState<string | null>(null)

  if (exercises.length === 0) {
    return (
      <p className={cn('px-1 py-6 text-center text-sm text-muted-foreground', className)}>
        {emptyLabel}
      </p>
    )
  }

  return (
    <div className={className}>
      {sectionTitle ? (
        <p className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {sectionTitle}
        </p>
      ) : null}
      <div className="divide-y divide-border/70">
        {groupByFamily
          ? groups.map((group) => (
              <FamilySearchRow
                key={group.familyKey}
                group={group}
                expanded={expandedKey === group.familyKey}
                onToggle={() =>
                  setExpandedKey((current) =>
                    current === group.familyKey ? null : group.familyKey,
                  )
                }
                onSelect={onSelect}
                onQuickAdd={onQuickAdd}
                quickAddState={quickAddState}
                pendingQuickAdd={pendingQuickAddKey === group.familyKey}
                onPendingQuickAdd={() => setPendingQuickAddKey(group.familyKey)}
                onClearPendingQuickAdd={() => setPendingQuickAddKey(null)}
                presentEquipment={presentEquipment}
              />
            ))
          : exercises.map((exercise) => (
              <FlatSearchRow
                key={exerciseSearchRowKey(exercise)}
                exercise={exercise}
                onSelect={onSelect}
                onQuickAdd={onQuickAdd}
                quickAddState={quickAddState}
                presentEquipment={presentEquipment}
              />
            ))}
      </div>
    </div>
  )
}

export function exerciseToDetailTarget(exercise: Exercise) {
  return {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    exerciseNameFr: exercise.name_fr,
    muscleGroup: exercise.muscle_group,
    equipment: exercise.equipment,
  }
}
