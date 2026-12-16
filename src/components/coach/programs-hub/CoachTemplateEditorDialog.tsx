import { ProgramBuilderSheet } from '@/components/coach/ProgramBuilderSheet'
import { ProgramSessionEditorPanel } from '@/components/coach/ProgramSessionEditorPanel'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { BREAKPOINT_QUERIES, useMediaQuery } from '@/hooks/useMediaQuery'
import type { ExercisePickerReturnTo } from '@/lib/workout/exercise-picker-session'

const TITLE = 'Modèle de séance'
const DESCRIPTION =
  'Les modifications s’appliquent aux prochaines séances posées ; les programmes déjà publiés gardent leur copie.'

/** Édition d'un modèle de la bibliothèque coach hors programme. */
export function CoachTemplateEditorDialog({
  templateId,
  pickerReturnTo,
  onClose,
  onDuplicated,
}: {
  templateId: string | null
  pickerReturnTo: ExercisePickerReturnTo
  onClose: () => void
  onDuplicated: (templateId: string) => void
}) {
  const isDesktop = useMediaQuery(BREAKPOINT_QUERIES.md)
  const open = Boolean(templateId)

  const body = templateId ? (
    <ProgramSessionEditorPanel
      key={templateId}
      templateId={templateId}
      pickerReturnTo={{
        ...pickerReturnTo,
        search: { ...pickerReturnTo.search, editTemplate: templateId },
      }}
      onClose={onClose}
      onDuplicated={onDuplicated}
    />
  ) : null

  if (!isDesktop) {
    return (
      <ProgramBuilderSheet
        open={open}
        onOpenChange={(next) => (next ? undefined : onClose())}
        title={TITLE}
        description={DESCRIPTION}
      >
        {body}
      </ProgramBuilderSheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      {/* Le panneau porte sa propre croix : on masque celle du Dialog. */}
      <DialogContent
        className="[&>button:last-child]:hidden flex max-h-[90dvh] w-full max-w-2xl sm:max-w-2xl flex-col gap-0 overflow-hidden rounded-[20px] border-0 bg-surface p-0 shadow-none"
      >
        <DialogTitle className="sr-only">{TITLE}</DialogTitle>
        <DialogDescription className="sr-only">{DESCRIPTION}</DialogDescription>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{body}</div>
      </DialogContent>
    </Dialog>
  )
}
