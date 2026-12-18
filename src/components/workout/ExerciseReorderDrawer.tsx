import { useEffect, useRef, useState } from 'react'
import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react'

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import {
  prepareForSortableDrag,
  restorePointerInteraction,
  useSortableSensors,
  wrapSortableDragEnd,
} from '@/lib/dnd/interaction'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { DisplayExerciseName } from '@/components/workout/DisplayExerciseName'
import { useExerciseDisplayName } from '@/hooks/useExerciseDisplayName'
import { moveTargetIndex, reorderAnnouncement } from '@/lib/workout/reorder-move'
import type { ActiveExerciseEntry } from '@/lib/workout/active-store'
import { lineKeyOf } from '@/lib/workout/line-key'

type ExerciseReorderDrawerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  exercises: ActiveExerciseEntry[]
  onReorder: (from: number, to: number) => void
}

function ReorderItem({
  exercise,
  index,
  total,
  onMove,
}: {
  exercise: ActiveExerciseEntry
  index: number
  total: number
  onMove: (index: number, direction: -1 | 1, name: string) => void
}) {
  const lineKey = lineKeyOf(exercise, index)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: lineKey })
  const name =
    useExerciseDisplayName({
      name: exercise.exerciseName,
      name_fr: exercise.exerciseNameFr,
      id: exercise.exerciseId,
    }) || exercise.exerciseName

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'flex items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5',
        isDragging && 'opacity-70 shadow-md',
      )}
    >
      <button
        type="button"
        className="shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing"
        aria-label="Réordonner"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-black">
          <DisplayExerciseName
            name={exercise.exerciseName}
            nameFr={exercise.exerciseNameFr}
            exerciseId={exercise.exerciseId}
          />
        </p>
        <p className="text-xs text-muted-foreground">
          {exercise.sets.length} série{exercise.sets.length !== 1 ? 's' : ''}
        </p>
      </div>
      <span className="shrink-0 font-data text-xs text-muted-foreground">
        {index + 1}
      </span>
      {/* Alternative clavier / tactile au glisser-déposer (rule 31). */}
      <div className="flex shrink-0 gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={`Monter ${name}`}
          data-move={`${lineKey}:up`}
          disabled={moveTargetIndex(index, -1, total) == null}
          onClick={() => onMove(index, -1, name)}
        >
          <ChevronUp className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label={`Descendre ${name}`}
          data-move={`${lineKey}:down`}
          disabled={moveTargetIndex(index, 1, total) == null}
          onClick={() => onMove(index, 1, name)}
        >
          <ChevronDown className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  )
}

export function ExerciseReorderDrawer({
  open,
  onOpenChange,
  exercises,
  onReorder,
}: ExerciseReorderDrawerProps) {
  const sensors = useSortableSensors()
  const listRef = useRef<HTMLDivElement>(null)
  const [announcement, setAnnouncement] = useState('')

  function handleMove(index: number, direction: -1 | 1, name: string) {
    const target = moveTargetIndex(index, direction, exercises.length)
    if (target == null) return
    const moved = exercises[index]
    onReorder(index, target)
    setAnnouncement(reorderAnnouncement(name, target + 1, exercises.length))
    if (!moved) return
    // Garder le focus sur la ligne déplacée ; en bout de liste, l'autre bouton.
    const key = lineKeyOf(moved, target)
    const atEdge = moveTargetIndex(target, direction, exercises.length) == null
    const side = direction === -1 ? (atEdge ? 'down' : 'up') : atEdge ? 'up' : 'down'
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLButtonElement>(`[data-move="${key}:${side}"]`)
        ?.focus()
    })
  }

  useEffect(() => {
    if (!open) {
      restorePointerInteraction()
    }
  }, [open])

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) {
      return
    }

    const oldIndex = exercises.findIndex((item, index) => lineKeyOf(item, index) === active.id)
    const newIndex = exercises.findIndex((item, index) => lineKeyOf(item, index) === over.id)
    if (oldIndex < 0 || newIndex < 0) {
      return
    }

    onReorder(oldIndex, newIndex)
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) {
          restorePointerInteraction()
        }
      }}
    >
      <DrawerContent className="max-h-[85vh] rounded-t-2xl">
        <DrawerHeader>
          <DrawerTitle className="font-display font-black">
            Réorganiser les exercices
          </DrawerTitle>
          <DrawerDescription>
            Glissez les exercices ou utilisez les flèches pour changer leur ordre dans la séance.
          </DrawerDescription>
        </DrawerHeader>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={prepareForSortableDrag}
          onDragCancel={restorePointerInteraction}
          onDragEnd={wrapSortableDragEnd(handleDragEnd)}
        >
          <SortableContext
            items={exercises.map((exercise, index) => lineKeyOf(exercise, index))}
            strategy={verticalListSortingStrategy}
          >
            <div ref={listRef} className="space-y-2 overflow-y-auto px-4 pb-6">
              {exercises.map((exercise, index) => (
                <ReorderItem
                  key={lineKeyOf(exercise, index)}
                  exercise={exercise}
                  index={index}
                  total={exercises.length}
                  onMove={handleMove}
                />
              ))}
            </div>
            <p className="sr-only" aria-live="polite">
              {announcement}
            </p>
          </SortableContext>
        </DndContext>
      </DrawerContent>
    </Drawer>
  )
}
