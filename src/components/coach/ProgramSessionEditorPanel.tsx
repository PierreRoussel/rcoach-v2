import { useMemo, useRef, useState } from 'react'
import { Copy, X } from 'lucide-react'

import {
  TemplateEditorForm,
  type TemplateEditorFormHandle,
  type TemplateEditorSessionConfig,
} from '@/components/workout/TemplateEditorForm'
import { TemplateMuscleMapAside } from '@/components/coach/template-editor/TemplateMuscleMapAside'
import { TemplateEditorWideLayout } from '@/components/coach/template-editor/TemplateEditorWideDialog'
import { Button } from '@/components/ui/button'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  templateToDraft,
  useDuplicateWorkoutTemplate,
  useSaveWorkoutTemplate,
  useWorkoutTemplate,
  type TemplateExerciseDraft,
} from '@/hooks/useWorkoutTemplates'
import type { ExercisePickerReturnTo } from '@/lib/workout/exercise-picker-session'
import { describeActionError } from '@/lib/ui/query-error'

type ProgramSessionEditorPanelProps = {
  templateId: string
  pickerReturnTo: ExercisePickerReturnTo
  onClose: () => void
  onDuplicated: (templateId: string) => void
  onDeleted?: (templateId: string) => void
  /** Modale desktop large : en-tête d'actions + schéma musculaire à droite. */
  wide?: boolean
}

export function ProgramSessionEditorPanel({
  templateId,
  pickerReturnTo,
  onClose,
  onDuplicated,
  onDeleted,
  wide = false,
}: ProgramSessionEditorPanelProps) {
  const [draftExercises, setDraftExercises] = useState<TemplateExerciseDraft[] | null>(null)
  const formRef = useRef<TemplateEditorFormHandle>(null)
  const { data: template, isLoading, error } = useWorkoutTemplate(templateId)
  const saveTemplate = useSaveWorkoutTemplate()
  const duplicateTemplate = useDuplicateWorkoutTemplate({ scope: 'coach' })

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
  }

  async function handleDuplicate() {
    if (!template) {
      return
    }

    const created = await duplicateTemplate.mutateAsync(template)
    onDuplicated(created.id)
  }

  if (isLoading) {
    return <p className={wide ? 'p-6 text-sm text-text2' : 'text-sm text-text2'}>Chargement de la séance…</p>
  }

  if (error || !template || !initial) {
    return (
      <p className={wide ? 'p-6 text-sm text-destructive' : 'text-sm text-destructive'} role="alert">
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
      onDeleted={() => {
        onDeleted?.(templateId)
        onClose()
      }}
      onSave={handleSave}
    />
  )

  if (wide) {
    return (
      <TemplateEditorWideLayout
        eyebrow="Modifier le modèle"
        heading={template.name}
        description="Les modifications s’appliquent aux prochaines séances posées ; les programmes déjà publiés gardent leur copie."
        actions={
          <>
            <Button
              type="button"
              variant="soft"
              disabled={duplicateTemplate.isPending}
              onClick={() => void handleDuplicate()}
            >
              <Copy className="size-4" />
              Dupliquer
            </Button>
            <Button type="button" variant="soft" onClick={onClose}>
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
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Fermer l’éditeur"
              onClick={onClose}
            >
              <X className="size-4" />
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
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
            Adapter la séance
          </p>
          <h2 className="m-0 text-base font-bold text-text">{template.name}</h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Fermer l’éditeur"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="soft" onClick={onClose}>
          Annuler
        </Button>
        <Button
          type="button"
          variant="soft"
          disabled={duplicateTemplate.isPending}
          onClick={() => void handleDuplicate()}
        >
          <Copy className="size-4" />
          Dupliquer
        </Button>
      </div>
      <Button
        type="button"
        variant="pill"
        disabled={saveTemplate.isPending}
        onClick={() => void formRef.current?.save()}
      >
        {saveTemplate.isPending ? 'Enregistrement…' : 'Enregistrer'}
      </Button>

      {form}
    </div>
  )
}
