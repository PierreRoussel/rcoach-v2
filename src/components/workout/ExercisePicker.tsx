import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  launchExercisePickerPage,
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
