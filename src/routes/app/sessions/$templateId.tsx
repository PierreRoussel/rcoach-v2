import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMemo } from 'react'
import { ArrowLeft } from 'lucide-react'

import { ListSkeleton } from '@/design-system'
import { TemplateEditorForm } from '@/components/workout/TemplateEditorForm'
import type { TemplateEditorSessionConfig } from '@/components/workout/TemplateEditorForm'
import { Button } from '@/components/ui/button'
import {
  DEFAULT_GLOBAL_REST_SECONDS,
  templateToDraft,
  useSaveWorkoutTemplate,
  useWorkoutTemplate,
  type TemplateExerciseDraft,
} from '@/hooks/useWorkoutTemplates'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import { confirmReplaceActiveWorkout } from '@/lib/workout/replace-active-workout'
import { templateExercisesToActive } from '@/lib/workout/template-mapper'
import { DEFAULT_EMOM_COUNTDOWN_SECONDS } from '@/lib/workout/emom-store'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/app/sessions/$templateId')({
  component: EditSessionTemplatePage,
})

function EditSessionTemplatePage() {
  const { templateId } = Route.useParams()
  const navigate = useNavigate()
  const { data: template, isLoading, error } = useWorkoutTemplate(templateId)
  const saveTemplate = useSaveWorkoutTemplate()
  const startWorkoutFromTemplate = useActiveWorkoutStore(
    (state) => state.startWorkoutFromTemplate,
  )

  const initial = useMemo(() => {
    if (!template) {
      return null
    }

    try {
      return templateToDraft(template)
    } catch {
      // Defensive: never let a draft mapping throw into TanStack's default
      // "Something went wrong!" on /app/sessions/$templateId after a share import.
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
      defaultRestSeconds: DEFAULT_GLOBAL_REST_SECONDS,
      sessionMode: config.sessionMode,
      emomIntervalSeconds: config.emomIntervalSeconds,
      emomTotalMinutes: config.emomTotalMinutes,
      exercises,
    })
  }

  async function handleStart(
    name: string,
    exercises: TemplateExerciseDraft[],
    folderName: string | null,
    config: TemplateEditorSessionConfig,
  ) {
    await saveTemplate.mutateAsync({
      templateId,
      name,
      folderName,
      defaultRestSeconds: DEFAULT_GLOBAL_REST_SECONDS,
      sessionMode: config.sessionMode,
      emomIntervalSeconds: config.emomIntervalSeconds,
      emomTotalMinutes: config.emomTotalMinutes,
      exercises,
    })
    if (!(await confirmReplaceActiveWorkout())) return
    await startWorkoutFromTemplate(
      name,
      templateExercisesToActive(exercises, config.sessionMode),
      DEFAULT_GLOBAL_REST_SECONDS,
      templateId,
      {
        sessionMode: config.sessionMode,
        emom:
          config.sessionMode === 'emom'
            ? {
                intervalSeconds: config.emomIntervalSeconds,
                totalMinutes: config.emomTotalMinutes,
                countdownSeconds: DEFAULT_EMOM_COUNTDOWN_SECONDS,
              }
            : undefined,
      },
    )
    await navigate({ to: '/app/workout/active' })
  }

  if (isLoading) {
    return <ListSkeleton rows={3} label="Chargement du modèle" />
  }

  if (error || !template || !initial) {
    return (
      <p className="text-sm text-destructive" role="alert">
        {describeActionError(error, 'Modèle introuvable.')}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        <Button variant="soft" size="sm" asChild>
          <Link to="/app/sessions">
            <ArrowLeft className="size-4" />
            Séances
          </Link>
        </Button>
        <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
          Modifier la séance
        </h1>
      </div>
      <TemplateEditorForm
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
        onSave={handleSave}
        onStart={handleStart}
      />
    </div>
  )
}
