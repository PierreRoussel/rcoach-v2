import { useMemo, useRef, useState } from 'react'

import {
  TemplateEditorForm,
  type TemplateEditorFormHandle,
  type TemplateEditorSessionConfig,
} from '@/components/workout/TemplateEditorForm'
import { ProgramBuilderSheet } from '@/components/coach/ProgramBuilderSheet'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  SessionNameDialog,
  type SessionNameDialogSessionConfig,
} from '@/components/workout/SessionNameDialog'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  templateToDraft,
  useCreateEmptyWorkoutTemplate,
  useSaveWorkoutTemplate,
  useWorkoutTemplate,
  type TemplateExerciseDraft,
} from '@/hooks/useWorkoutTemplates'
import { BREAKPOINT_QUERIES, useMediaQuery } from '@/hooks/useMediaQuery'
import type { WorkoutTemplateScope } from '@/lib/graphql/operations'
import type { ExercisePickerReturnTo } from '@/lib/workout/exercise-picker-session'

type ProgramCreateTemplateDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  pickerReturnTo: ExercisePickerReturnTo
  onCreated: (templateId: string) => void
  /** Bibliothèque coach par défaut : le modèle n'apparaît pas dans les séances perso. */
  scope?: WorkoutTemplateScope
  /** Libellé de l'éditeur (ex. « Nouveau modèle de séance » hors programme). */
  description?: string
}

const EDITOR_TITLE = 'Créateur de modèle'
const EDITOR_DESCRIPTION =
  'Ajoutez exercices et séries, puis enregistrez pour l’utiliser dans le planning.'

export function ProgramCreateTemplateDialog({
  open,
  onOpenChange,
  pickerReturnTo,
  onCreated,
  scope = 'coach',
  description = EDITOR_DESCRIPTION,
}: ProgramCreateTemplateDialogProps) {
  const [templateId, setTemplateId] = useState<string | null>(null)
  const createEmpty = useCreateEmptyWorkoutTemplate()
  /** Below `md` the editor opens as a full-height bottom sheet (rule 31). */
  const isDesktop = useMediaQuery(BREAKPOINT_QUERIES.md)

  function handleOpenChange(next: boolean) {
    if (!next) {
      setTemplateId(null)
    }
    onOpenChange(next)
  }

  async function handleNamed(
    name: string,
    sessionConfig?: SessionNameDialogSessionConfig,
  ) {
    const created = await createEmpty.mutateAsync({
      name,
      sessionMode: sessionConfig?.sessionMode,
      emomIntervalSeconds: sessionConfig?.emomIntervalSeconds,
      emomTotalMinutes: sessionConfig?.emomTotalMinutes,
      scope,
    })
    setTemplateId(created.id)
  }

  if (!templateId) {
    return (
      <SessionNameDialog
        open={open}
        onOpenChange={handleOpenChange}
        onConfirm={handleNamed}
        isPending={createEmpty.isPending}
        title="Créer un modèle"
        description="Nommez la séance, puis composez les exercices sans quitter le programme."
        confirmLabel="Ouvrir l’éditeur"
        showSessionMode
      />
    )
  }

  const editorBody = (
    <CreateTemplateEditorBody
      templateId={templateId}
      pickerReturnTo={{
        ...pickerReturnTo,
        search: {
          ...pickerReturnTo.search,
          editTemplate: templateId,
        },
      }}
      onSaved={() => {
        onCreated(templateId)
        handleOpenChange(false)
      }}
      onCancel={() => handleOpenChange(false)}
      onDeleted={() => handleOpenChange(false)}
    />
  )

  if (!isDesktop) {
    return (
      <ProgramBuilderSheet
        open={open}
        onOpenChange={handleOpenChange}
        title={EDITOR_TITLE}
        description={description}
      >
        {editorBody}
      </ProgramBuilderSheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] w-full max-w-2xl flex-col gap-0 overflow-hidden rounded-[20px] border-0 bg-surface p-0 shadow-none">
        <DialogHeader className="shrink-0 space-y-1 border-b border-line px-5 py-4 pr-12 text-left">
          <DialogTitle className="text-base font-bold">{EDITOR_TITLE}</DialogTitle>
          <DialogDescription className="text-[13px] text-text2">
            {description}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {editorBody}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function CreateTemplateEditorBody({
  templateId,
  pickerReturnTo,
  onSaved,
  onCancel,
  onDeleted,
}: {
  templateId: string
  pickerReturnTo: ExercisePickerReturnTo
  onSaved: () => void
  onCancel: () => void
  onDeleted: () => void
}) {
  const formRef = useRef<TemplateEditorFormHandle>(null)
  const { data: template, isLoading, error } = useWorkoutTemplate(templateId)
  const saveTemplate = useSaveWorkoutTemplate()

  const initial = useMemo(() => {
    if (!template) {
      return null
    }

    try {
      return templateToDraft(template)
    } catch {
      return null
    }
  }, [template])

  async function handleSave(
    name: string,
    exercises: TemplateExerciseDraft[],
    folderName: string | null,
    config: TemplateEditorSessionConfig,
  ) {
    await saveTemplate.mutateAsync({
      templateId,
      name,
      folderName,
      defaultRestSeconds: template?.default_rest_seconds ?? DEFAULT_GLOBAL_REST_SECONDS,
      sessionMode: config.sessionMode,
      emomIntervalSeconds: config.emomIntervalSeconds,
      emomTotalMinutes: config.emomTotalMinutes,
      exercises,
    })
    onSaved()
  }

  if (isLoading) {
    return <p className="text-sm text-text2">Chargement de l’éditeur…</p>
  }

  if (error || !template || !initial) {
    return (
      <p className="text-sm text-destructive" role="alert">
        {error instanceof Error ? error.message : 'Modèle introuvable.'}
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="soft" onClick={onCancel}>
          Annuler
        </Button>
        <Button
          type="button"
          variant="pill"
          disabled={saveTemplate.isPending}
          onClick={() => void formRef.current?.save()}
        >
          {saveTemplate.isPending ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
      </div>
      <TemplateEditorForm
        ref={formRef}
        key={`${template.id}-${template.updated_at}`}
        templateId={templateId}
        shareToken={template.share_token ?? null}
        initialName={template.name}
        initialFolderName={template.folder_name ?? null}
        initialExercises={initial.exercises}
        initialSessionMode={initial.sessionMode}
        initialEmomIntervalSeconds={initial.emomIntervalSeconds}
        initialEmomTotalMinutes={initial.emomTotalMinutes}
        isSaving={saveTemplate.isPending}
        hidePrimaryActions
        pickerReturnTo={pickerReturnTo}
        onDeleted={onDeleted}
        onSave={handleSave}
      />
    </div>
  )
}
