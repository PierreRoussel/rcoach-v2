import { createFileRoute, useBlocker, useNavigate } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { ProgramEditor, type ProgramEditorHeaderValues } from '@/components/coach/ProgramEditor'
import { useCatalogSessionTemplates, useImportCatalogSessionTemplate } from '@/hooks/useCatalogSessionTemplates'
import { useCreateCoachProgram } from '@/hooks/useCoachPrograms'
import { useCoachSessionTemplates } from '@/hooks/useCoachSessionTemplates'
import {
  programDraftLeaveDescription,
  shouldWarnBeforeLeavingProgramDraft,
  type ProgramSessionRecord,
} from '@/lib/coach/program-builder'
import {
  buildProgramTemplateSnapshot,
  type ProgramTemplateSnapshot,
} from '@/lib/coach/program-snapshot'
import { GET_WORKOUT_TEMPLATE } from '@/lib/graphql/operations'
import { graphqlRequestWithLineEquipmentFallback } from '@/lib/graphql/line-equipment-request'
import { useAuth } from '@/lib/nhost/AuthProvider'
import { requestConfirm } from '@/lib/ui/confirm-store'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/coach/programs/new')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { editTemplate?: string; athlete?: string } => {
    const editTemplate =
      typeof search.editTemplate === 'string' ? search.editTemplate : undefined
    // Préassignation depuis la fiche client (audit P1-02).
    const athlete = typeof search.athlete === 'string' ? search.athlete : undefined
    return {
      ...(editTemplate ? { editTemplate } : {}),
      ...(athlete ? { athlete } : {}),
    }
  },
  component: CoachProgramWizardPage,
})

type LocalProgramSession = ProgramSessionRecord & {
  template_snapshot: ProgramTemplateSnapshot
}

function CoachProgramWizardPage() {
  const navigate = useNavigate()
  const { editTemplate, athlete } = Route.useSearch()
  const { nhost } = useAuth()
  const { data: catalogItems = [] } = useCatalogSessionTemplates()
  const importCatalog = useImportCatalogSessionTemplate()
  const createProgram = useCreateCoachProgram()

  const [localSessions, setLocalSessions] = useState<LocalProgramSession[]>([])
  const { data: templates } = useCoachSessionTemplates({
    assignedTemplateIds: localSessions.map((session) => session.workout_template_id),
  })
  const [catalogBusySlug, setCatalogBusySlug] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const publishedRef = useRef(false)

  // Séances en mémoire jusqu'à la publication : avertir avant de les perdre.
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (
        !shouldWarnBeforeLeavingProgramDraft({
          sessionCount: localSessions.length,
          published: publishedRef.current,
          currentPathname: current.pathname,
          nextPathname: next.pathname,
        })
      ) {
        return false
      }
      const leave = await requestConfirm({
        title: 'Quitter sans publier ?',
        description: programDraftLeaveDescription(localSessions.length),
        confirmLabel: 'Quitter',
        cancelLabel: 'Rester',
        destructive: true,
      })
      return !leave
    },
    enableBeforeUnload: () => localSessions.length > 0 && !publishedRef.current,
  })

  async function snapshotTemplate(templateId: string) {
    const templateData = await graphqlRequestWithLineEquipmentFallback<{
      workout_templates_by_pk: Parameters<typeof buildProgramTemplateSnapshot>[0] | null
    }>(nhost, GET_WORKOUT_TEMPLATE, { id: templateId })

    const template = templateData.workout_templates_by_pk
    if (!template) {
      throw new Error('Modèle introuvable.')
    }

    return buildProgramTemplateSnapshot(template)
  }

  async function handleAssign(weekIndex: number, dayOfWeek: number, templateId: string) {
    setError(null)

    try {
      const snapshot = await snapshotTemplate(templateId)
      const sortOrder = localSessions.filter(
        (session) =>
          session.week_index === weekIndex && session.day_of_week === dayOfWeek,
      ).length

      setLocalSessions((current) => [
        ...current,
        {
          id: `local-${weekIndex}-${dayOfWeek}-${sortOrder}-${templateId}`,
          week_index: weekIndex,
          day_of_week: dayOfWeek,
          workout_template_id: templateId,
          sort_order: sortOrder,
          template_snapshot: snapshot,
          time_local: null,
        },
      ])
    } catch (assignError) {
      setError(
        describeActionError(assignError, 'Impossible d’ajouter la séance.'),
      )
    }
  }

  async function handleImportCatalog(slug: string) {
    setCatalogBusySlug(slug)
    try {
      const created = await importCatalog.mutateAsync({ slug, scope: 'coach' })
      return created.id
    } finally {
      setCatalogBusySlug(null)
    }
  }

  async function handlePublish({ name, athleteId, durationWeeks, startDate }: ProgramEditorHeaderValues) {
    setError(null)

    if (localSessions.length === 0) {
      setError('Ajoutez au moins une séance au calendrier.')
      return
    }

    try {
      const program = await createProgram.mutateAsync({
        name: name.trim(),
        athleteId: athleteId || null,
        durationWeeks,
        startDate,
        // Sans client : brouillon, assignable plus tard depuis la modification.
        status: athleteId ? 'active' : 'draft',
        sessions: localSessions.map((session) => ({
          weekIndex: session.week_index,
          dayOfWeek: session.day_of_week,
          workoutTemplateId: session.workout_template_id,
          sortOrder: session.sort_order,
          templateSnapshot: session.template_snapshot,
          timeLocal: session.time_local,
        })),
      })

      publishedRef.current = true
      await navigate({
        to: '/coach/programs/$programId',
        params: { programId: program.id },
        search: {},
      })
    } catch (publishError) {
      setError(
        describeActionError(publishError, 'Publication impossible.'),
      )
    }
  }

  return (
    <>
      <CoachPageTitle title="Nouveau programme" />
      <ProgramEditor
        mode="create"
        initialValues={athlete ? { athleteId: athlete } : undefined}
        submitLabel="Publier le programme"
        submitPendingLabel="Publication…"
        submitPending={createProgram.isPending}
        error={error}
        onSubmit={(values) => void handlePublish(values)}
        workspace={{
          sessions: localSessions,
          templates,
          catalogItems,
          pickerReturnTo: {
            to: '/coach/programs/new',
            search:
              editTemplate || athlete
                ? { ...(editTemplate ? { editTemplate } : {}), ...(athlete ? { athlete } : {}) }
                : undefined,
          },
          initialEditTemplateId: editTemplate,
          catalogBusySlug,
          onAssign: handleAssign,
          onAdaptSession: async (sessionId, snapshot) => {
            setLocalSessions((current) =>
              current.map((session) =>
                session.id === sessionId ? { ...session, template_snapshot: snapshot } : session,
              ),
            )
          },
          onRemove: (sessionId) => {
            const removed = localSessions.find((session) => session.id === sessionId)
            setLocalSessions((current) => current.filter((session) => session.id !== sessionId))
            if (!removed) return
            toast('Séance retirée', {
              action: {
                label: 'Annuler',
                onClick: () =>
                  setLocalSessions((current) =>
                    current.some((session) => session.id === removed.id)
                      ? current
                      : [...current, removed],
                  ),
              },
            })
          },
          onChangeTime: (sessionId, timeLocal) => {
            setLocalSessions((current) =>
              current.map((session) =>
                session.id === sessionId ? { ...session, time_local: timeLocal } : session,
              ),
            )
          },
          onImportCatalog: handleImportCatalog,
          onTemplateDeleted: (templateId) => {
            setLocalSessions((current) =>
              current.filter((session) => session.workout_template_id !== templateId),
            )
          },
        }}
      />
    </>
  )
}
