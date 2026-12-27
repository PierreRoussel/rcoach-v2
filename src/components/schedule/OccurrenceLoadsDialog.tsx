import { format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'
import { toast } from 'sonner'

import { FullPageDialog } from '@/components/ui/full-page-dialog'
import { PlannedLoadsDialog } from '@/components/workout/PlannedLoadsDialog'
import { useSetPlannedLoads } from '@/hooks/useScheduledSessions'
import { templateToDraft, useWorkoutTemplate } from '@/hooks/useWorkoutTemplates'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'
import {
  applyPlannedLoads,
  buildPlannedLoads,
  toPlannedSet,
  type PlannedLine,
} from '@/lib/schedule/planned-loads'
import { remapPlannedLoads } from '@/lib/schedule/planned-loads-remap'
import { describeActionError } from '@/lib/ui/query-error'

/** Planning de l'athlète : charges d'une seule occurrence, même si la séance est récurrente. */
export function OccurrenceLoadsDialog({
  occurrence,
  onClose,
}: {
  occurrence: ScheduleOccurrence
  onClose: () => void
}) {
  const templateId = occurrence.workoutTemplateId ?? ''
  const { data: template, error } = useWorkoutTemplate(templateId)
  const setPlannedLoads = useSetPlannedLoads()
  const title = `Charges du ${format(parseISO(occurrence.date), 'd MMMM', { locale: fr })}`
  const description = `${occurrence.title} : ces valeurs ne valent que pour cette date, votre modèle ne change pas.`

  if (!template) {
    return (
      <FullPageDialog open onOpenChange={(open) => !open && onClose()} title={title}>
        <p className="text-sm text-text2" role={error ? 'alert' : undefined}>
          {error ? describeActionError(error, 'Modèle introuvable.') : 'Chargement de la séance…'}
        </p>
      </FullPageDialog>
    )
  }

  const draft = templateToDraft(template)
  if (draft.sessionMode === 'emom') {
    return (
      <FullPageDialog open onOpenChange={(open) => !open && onClose()} title={title}>
        <p className="text-sm text-text2">
          Les charges par date ne sont pas disponibles pour les séances EMOM. Modifiez le modèle.
        </p>
      </FullPageDialog>
    )
  }

  const toLines = (exercises: typeof draft.exercises): PlannedLine[] =>
    exercises.map((line) => ({
      exerciseId: line.exerciseId,
      exerciseName: line.exerciseNameFr?.trim() || line.exerciseName,
      sets: line.sets.map(toPlannedSet),
    }))
  const base = toLines(draft.exercises)

  async function save(loads: ReturnType<typeof buildPlannedLoads>, message: string) {
    await setPlannedLoads.mutateAsync({ sessionId: occurrence.sessionId, date: occurrence.date, loads })
    toast.success(message)
  }

  return (
    <PlannedLoadsDialog
      title={title}
      description={description}
      lines={toLines(applyPlannedLoads(draft.exercises, remapPlannedLoads(occurrence.plannedLoads)))}
      onSave={(lines) => save(buildPlannedLoads(templateId, base, lines), 'Charges enregistrées pour cette date')}
      onReset={
        occurrence.plannedLoads
          ? () => save(null, 'Charges du modèle rétablies')
          : undefined
      }
      onClose={onClose}
    />
  )
}
