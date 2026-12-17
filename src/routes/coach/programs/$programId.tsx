import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { toast } from 'sonner'

import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CoachPageSkeleton } from '@/components/coach/CoachPageSkeleton'
import { ProgramEditor } from '@/components/coach/ProgramEditor'
import { Button } from '@/components/ui/button'
import { useProgram } from '@/hooks/useCoach'
import { localTodayIso } from '@/lib/coach/program-builder'
import {
  parseProgramDayIso,
  programDayIsoToDate,
} from '@/lib/coach/program-session-import'
import {
  useAssignProgramSession,
  useRemoveProgramSession,
  useUpdateCoachProgram,
  useUpdateProgramSession,
} from '@/hooks/useCoachPrograms'
import {
  useCatalogSessionTemplates,
  useImportCatalogSessionTemplate,
} from '@/hooks/useCatalogSessionTemplates'
import { useCoachSessionTemplates } from '@/hooks/useCoachSessionTemplates'

export const Route = createFileRoute('/coach/programs/$programId')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { editTemplate?: string; day?: string } => {
    const editTemplate =
      typeof search.editTemplate === 'string' ? search.editTemplate : undefined
    const day = parseProgramDayIso(search.day) ?? undefined
    return {
      ...(editTemplate ? { editTemplate } : {}),
      ...(day ? { day } : {}),
    }
  },
  component: ProgramDetailPage,
})

function ProgramDetailPage() {
  const { programId } = Route.useParams()
  const { editTemplate, day } = Route.useSearch()
  const navigate = useNavigate()
  const { data: program, isLoading, error } = useProgram(programId)
  const { data: templates } = useCoachSessionTemplates({
    assignedTemplateIds: (program?.program_sessions ?? []).map(
      (session) => session.workout_template_id,
    ),
  })
  const { data: catalogItems = [] } = useCatalogSessionTemplates()
  const importCatalog = useImportCatalogSessionTemplate()
  const assignSession = useAssignProgramSession()
  const updateProgramSession = useUpdateProgramSession()
  const removeProgramSession = useRemoveProgramSession()
  const [catalogBusySlug, setCatalogBusySlug] = useState<string | null>(null)
  const updateProgram = useUpdateCoachProgram()
  const [saveError, setSaveError] = useState<string | null>(null)

  if (isLoading) {
    return <CoachPageSkeleton variant="editor" />
  }

  if (error || !program) {
    return (
      <CoachDeadEnd to="/coach/programs" actionLabel="Retour aux programmes" tone="error">
        {error instanceof Error ? error.message : 'Programme introuvable.'}
      </CoachDeadEnd>
    )
  }

  const isLegacyTemplate = program.is_template
  const durationWeeks = program.duration_weeks ?? (isLegacyTemplate ? 12 : 1)
  const startDate =
    program.start_date ?? localTodayIso()
  const sessions = (program.program_sessions ?? []).map((session) => ({
    id: session.id,
    week_index: session.week_index,
    day_of_week: session.day_of_week,
    workout_template_id: session.workout_template_id,
    sort_order: session.sort_order,
    template_snapshot: session.template_snapshot,
    time_local: session.time_local,
  }))

  return (
    <>
      <CoachPageTitle title={program.name} />
      <ProgramEditor
        key={program.id}
        mode="edit"
        initialValues={{
          name: program.name,
          athleteId: program.athlete_id ?? '',
          durationWeeks,
          startDate,
        }}
        notice={
          isLegacyTemplate
            ? `Ancien programme au format « jours »${
                program.program_days.length
                  ? ` (${program.program_days.map((programDay) => programDay.name).join(', ')})`
                  : ''
              }. Choisissez un client, une durée et une date de début puis enregistrez pour le passer au calendrier ; les jours existants ne sont pas repris.`
            : null
        }
        headerActions={
          <Button variant="soft" size="sm" className="min-h-11 w-auto" asChild>
            <Link
              to="/coach/programs/$programId/analytics"
              params={{ programId: program.id }}
              search={{}}
            >
              <BarChart3 className="size-4" />
              Statistiques
            </Link>
          </Button>
        }
        submitLabel="Enregistrer"
        submitPendingLabel="Enregistrement…"
        submitPending={updateProgram.isPending}
        error={saveError}
        onSubmit={(values) => {
          setSaveError(null)
          if (!values.name.trim()) {
            setSaveError('Nom requis.')
            return
          }
          updateProgram
            .mutateAsync({
              programId: program.id,
              ...values,
              convertFromTemplate: isLegacyTemplate,
            })
            .catch((updateError: unknown) =>
              setSaveError(
                updateError instanceof Error ? updateError.message : 'Enregistrement impossible.',
              ),
            )
        }}
        workspace={{
          sessions,
          templates,
          catalogItems,
          pickerReturnTo: {
            to: '/coach/programs/$programId',
            params: { programId: program.id },
            search: editTemplate ? { editTemplate } : undefined,
          },
          initialEditTemplateId: editTemplate,
          initialSelectedDate: day ? programDayIsoToDate(day) : undefined,
          // L'import par jour exige un programme calendrier (refusé sur l'ancien format).
          onImportSession: isLegacyTemplate
            ? undefined
            : (dayIso) => {
                void navigate({
                  to: '/coach/programs/$programId/import',
                  params: { programId: program.id },
                  search: { day: dayIso },
                })
              },
          catalogBusySlug,
          onAssign: (weekIndex, dayOfWeek, templateId) =>
            assignSession.mutateAsync({
              programId: program.id,
              weekIndex,
              dayOfWeek,
              workoutTemplateId: templateId,
            }),
          onRemove: (sessionId) => {
            setSaveError(null)
            const removed = sessions.find((session) => session.id === sessionId)
            removeProgramSession
              .mutateAsync({ programId: program.id, sessionId })
              .then(() => {
                if (!removed) return
                // Rule 31 : action destructive réversible → toast court avec « Annuler ».
                toast('Séance retirée du programme', {
                  action: {
                    label: 'Annuler',
                    onClick: () => {
                      assignSession
                        .mutateAsync({
                          programId: program.id,
                          weekIndex: removed.week_index,
                          dayOfWeek: removed.day_of_week,
                          workoutTemplateId: removed.workout_template_id,
                          sortOrder: removed.sort_order,
                          timeLocal: removed.time_local,
                        })
                        .catch((restoreError: unknown) =>
                          setSaveError(
                            restoreError instanceof Error
                              ? restoreError.message
                              : 'Impossible de remettre la séance.',
                          ),
                        )
                    },
                  },
                })
              })
              .catch((removeError: unknown) =>
                setSaveError(
                  removeError instanceof Error ? removeError.message : 'Suppression impossible.',
                ),
              )
          },
          onChangeTime: (sessionId, timeLocal) =>
            updateProgramSession.mutateAsync({
              programId: program.id,
              sessionId,
              changes: { time_local: timeLocal },
            }),
          onImportCatalog: async (slug) => {
            setCatalogBusySlug(slug)
            try {
              const created = await importCatalog.mutateAsync({ slug, scope: 'coach' })
              return created.id
            } finally {
              setCatalogBusySlug(null)
            }
          },
        }}
      />
    </>
  )
}
