import { useMemo, useRef, useState } from 'react'

import {
  TemplateEditorForm,
  type TemplateEditorFormHandle,
  type TemplateEditorSessionConfig,
} from '@/components/workout/TemplateEditorForm'
import { ProgramBuilderSheet } from '@/components/coach/ProgramBuilderSheet'
import { TemplateLimitDialog } from '@/components/subscription/TemplateLimitDialog'
import { TemplateMuscleMapAside } from '@/components/coach/template-editor/TemplateMuscleMapAside'
import {
  TemplateEditorWideDialog,
  TemplateEditorWideLayout,
} from '@/components/coach/template-editor/TemplateEditorWideDialog'
import { Button } from '@/components/ui/button'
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
import { useFreeTemplateQuota } from '@/hooks/useFreeTemplateQuota'
import { BREAKPOINT_QUERIES, useMediaQuery } from '@/hooks/useMediaQuery'
import type { WorkoutTemplateScope } from '@/lib/graphql/operations'
import { toTemplateCreateError } from '@/lib/workout/template-create-errors'
import type { ExercisePickerReturnTo } from '@/lib/workout/exercise-picker-session'
import { describeActionError } from '@/lib/ui/query-error'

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
  /** Plafond atteint pendant la création (course avec un autre onglet, cache périmé). */
  const [capHit, setCapHit] = useState(false)
  const createEmpty = useCreateEmptyWorkoutTemplate()
  const { atTemplateLimit } = useFreeTemplateQuota()
  /** Below `md` the editor opens as a full-height bottom sheet (rule 31). */
  const isDesktop = useMediaQuery(BREAKPOINT_QUERIES.md)

  function handleOpenChange(next: boolean) {
    if (!next) {
      setTemplateId(null)
      setCapHit(false)
    }
    onOpenChange(next)
  }

  async function handleNamed(
    name: string,
    sessionConfig?: SessionNameDialogSessionConfig,
  ) {
    try {
      const created = await createEmpty.mutateAsync({
        name,
        sessionMode: sessionConfig?.sessionMode,
        emomIntervalSeconds: sessionConfig?.emomIntervalSeconds,
        emomTotalMinutes: sessionConfig?.emomTotalMinutes,
        scope,
      })
      setTemplateId(created.id)
    } catch (error) {
      const createError = toTemplateCreateError(error)
      if (createError.capReached) {
        setCapHit(true)
        return
      }
      throw createError
    }
  }

  if (!templateId && (atTemplateLimit || capHit)) {
    return <TemplateLimitDialog open={open} onOpenChange={handleOpenChange} />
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
        keepOpenOnConfirm
        showSessionMode
      />
    )
  }

  const editorBody = (
    <CreateTemplateEditorBody
      wide={isDesktop}
      description={description}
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
    <TemplateEditorWideDialog
      open={open}
      onClose={() => handleOpenChange(false)}
      title={EDITOR_TITLE}
      description={description}
    >
      {editorBody}
    </TemplateEditorWideDialog>
  )
}

function CreateTemplateEditorBody({
  templateId,
  pickerReturnTo,
  onSaved,
  onCancel,
  onDeleted,
  wide = false,
  description,
}: {
  wide?: boolean
  description?: string
  templateId: string
  pickerReturnTo: ExercisePickerReturnTo
  onSaved: () => void
  onCancel: () => void
  onDeleted: () => void
}) {
  const formRef = useRef<TemplateEditorFormHandle>(null)
  const { data: template, isLoading, error } = useWorkoutTemplate(templateId)
  const saveTemplate = useSaveWorkoutTemplate()
  const [draftExercises, setDraftExercises] = useState<TemplateExerciseDraft[] | null>(null)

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
        {describeActionError(error, 'Modèle introuvable.')}
      </p>
    )
  }

  const form = (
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
      variant={wide ? 'wide' : 'default'}
      onExercisesChange={wide ? setDraftExercises : undefined}
      pickerReturnTo={pickerReturnTo}
      onDeleted={onDeleted}
      onSave={handleSave}
    />
  )

  if (wide) {
    return (
      <TemplateEditorWideLayout
        eyebrow="Créer un modèle"
        heading={template.name}
        description={description}
        actions={
          <>
            <Button type="button" variant="soft" onClick={onCancel}>
              Annuler
            </Button>
            <Button
              type="button"
              variant="pill"
              className="w-auto px-6"
              disabled={saveTemplate.isPending}
              onClick={() => void formRef.current?.save()}
            >
              {saveTemplate.isPending ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
          </>
        }
        aside={<TemplateMuscleMapAside exercises={draftExercises ?? initial.exercises} />}
      >
        {form}
      </TemplateEditorWideLayout>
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
      {form}
    </div>
  )
}
