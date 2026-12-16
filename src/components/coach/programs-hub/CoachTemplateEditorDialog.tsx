import { ProgramBuilderSheet } from '@/components/coach/ProgramBuilderSheet'
import { ProgramSessionEditorPanel } from '@/components/coach/ProgramSessionEditorPanel'
import { TemplateEditorWideDialog } from '@/components/coach/template-editor/TemplateEditorWideDialog'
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
      wide={isDesktop}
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
    <TemplateEditorWideDialog open={open} onClose={onClose} title={TITLE} description={DESCRIPTION}>
      {body}
    </TemplateEditorWideDialog>
  )
}
