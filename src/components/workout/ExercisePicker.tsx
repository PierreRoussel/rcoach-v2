import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Exercise } from '@/lib/graphql/operations'
import {
  openExercisePicker,
  type ExercisePickerContext,
  type ExercisePickerPresentLine,
  type ExercisePickerReturnTo,
} from '@/lib/workout/exercise-picker-session'

type ExercisePickerProps = {
  /** Lignes déjà présentes : badge « déjà ajouté », jamais exclues. */
  presentLines?: ExercisePickerPresentLine[]
  triggerLabel?: string
  triggerVariant?: 'soft' | 'outline'
  triggerClassName?: string
  hideTrigger?: boolean
  mode?: 'add' | 'replace'
  replaceIndex?: number
  context?: ExercisePickerContext
  returnTo: ExercisePickerReturnTo
  programId?: string
  programDayId?: string
  templateId?: string
}

export function ExercisePicker({
  presentLines = [],
  triggerLabel = 'Ajouter un exercice',
  triggerVariant = 'soft',
  triggerClassName,
  hideTrigger = false,
  mode = 'add',
  replaceIndex,
  context = 'active',
  returnTo,
  programId,
  programDayId,
  templateId,
}: ExercisePickerProps) {
  const navigate = useNavigate()

  function launchPicker() {
    launchExercisePickerPage({
      presentLines,
      mode,
      replaceIndex,
      context,
      returnTo,
      programId,
      programDayId,
      templateId,
      navigate: (options) => void navigate(options),
    })
  }

  if (hideTrigger) {
    return null
  }

  return (
    <Button
      type="button"
      variant={triggerVariant}
      className={cn('rounded-full', triggerClassName)}
      onClick={launchPicker}
    >
      <Plus className="size-4" />
      {triggerLabel}
    </Button>
  )
}

export function launchExercisePickerPage(options: {
  presentLines?: ExercisePickerPresentLine[]
  mode?: 'add' | 'replace'
  replaceIndex?: number
  context?: ExercisePickerContext
  returnTo: ExercisePickerReturnTo
  programId?: string
  programDayId?: string
  templateId?: string
  navigate: (options: {
    to: string
    search?: { context?: ExercisePickerContext }
    viewTransition?: boolean
  }) => void
}) {
  const context = options.context ?? 'active'

  openExercisePicker({
    presentLines: options.presentLines ?? [],
    mode: options.mode ?? 'add',
    replaceIndex: options.replaceIndex,
    context,
    returnTo: options.returnTo,
    programId: options.programId,
    programDayId: options.programDayId,
    templateId: options.templateId,
  })

  options.navigate({
    to: '/app/workout/add-exercise',
    search: { context },
    viewTransition: false,
  })
}
