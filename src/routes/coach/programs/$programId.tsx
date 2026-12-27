import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { BarChart3, Copy } from 'lucide-react'
import { toast } from 'sonner'

import { CoachDeadEnd } from '@/components/coach/CoachDeadEnd'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { CoachPageSkeleton } from '@/components/coach/CoachPageSkeleton'
import { ProgramEditor } from '@/components/coach/ProgramEditor'
import { Button } from '@/components/ui/button'
import { useProgram } from '@/hooks/useCoach'
import { localTodayIso } from '@/lib/coach/program-builder'
import { buildProgramDuplicateInput } from '@/lib/coach/program-editor-form'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import {
  parseProgramDayIso,
  programDayIsoToDate,
} from '@/lib/coach/program-session-import'
import {
  useAssignProgramSession,
  useCreateCoachProgram,
  useRemoveProgramSession,
  useUpdateCoachProgram,
  useUpdateProgramSession,
} from '@/hooks/useCoachPrograms'
import {
  useCatalogSessionTemplates,
  useImportCatalogSessionTemplate,
} from '@/hooks/useCatalogSessionTemplates'
import { useCoachSessionTemplates } from '@/hooks/useCoachSessionTemplates'
import { describeActionError } from '@/lib/ui/query-error'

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
  const duplicateProgram = useCreateCoachProgram()
  const [saveError, setSaveError] = useState<string | null>(null)

  if (isLoading) {
    return <CoachPageSkeleton variant="editor" />
  }

  if (error || !program) {
    return (
      <CoachDeadEnd to="/coach/programs" actionLabel="Retour aux programmes" tone="error">
        {describeActionError(error, 'Programme introuvable.')}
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
          <>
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
            {isLegacyTemplate ? null : (
              <Button
                type="button"
                variant="soft"
                size="sm"
                className="min-h-11 w-auto"
                disabled={duplicateProgram.isPending}
                onClick={() => {
                  setSaveError(null)
                  duplicateProgram
                    .mutateAsync(buildProgramDuplicateInput(program, localTodayIso()))
                    .then(async (copy) => {
                      toast.success('Copie créée', {
                        description: 'Choisissez le client et la date de début, puis enregistrez.',
                      })
                      await navigate({
                        to: '/coach/programs/$programId',
                        params: { programId: copy.id },
                        search: {},
                      })
                    })
                    .catch((duplicateError: unknown) =>
                      setSaveError(
                        describeActionError(duplicateError, 'Duplication impossible.'),
                      ),
                    )
                }}
              >
                <Copy className="size-4" />
                {duplicateProgram.isPending ? 'Duplication…' : 'Dupliquer'}
              </Button>
            )}
          </>
        }
        submitLabel="Enregistrer"
        submitPendingLabel="Enregistrement…"
        submitPending={updateProgram.isPending}
        error={saveError}
        onSubmit={(values) => {
          setSaveError(null)
          updateProgram
            .mutateAsync({
              programId: program.id,
              ...values,
              convertFromTemplate: isLegacyTemplate,
            })
            .then(() => toast.success('Programme enregistré'))
            .catch((updateError: unknown) =>
              setSaveError(
                describeActionError(updateError, 'Enregistrement impossible.'),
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
                          // Remettre la copie d'origine : une séance adaptée garde ses charges.
                          templateSnapshot: parseProgramTemplateSnapshot(removed.template_snapshot),
                        })
                        .catch((restoreError: unknown) =>
                          setSaveError(
                            describeActionError(restoreError, 'Impossible de remettre la séance.'),
                          ),
                        )
                    },
                  },
                })
              })
              .catch((removeError: unknown) =>
                setSaveError(
                  describeActionError(removeError, 'Suppression impossible.'),
                ),
              )
          },
          onAdaptSession: (sessionId, snapshot) =>
            updateProgramSession.mutateAsync({
              programId: program.id,
              sessionId,
              changes: { template_snapshot: snapshot },
            }),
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
