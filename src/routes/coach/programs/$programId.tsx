import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, BarChart3, FileInput, Plus, Trash2 } from 'lucide-react'

import { ExercisePicker } from '@/components/workout/ExercisePicker'
import { Button } from '@/components/ui/button'
import { useExercisePickerConsumer } from '@/hooks/useExercisePickerConsumer'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PageHeader, Pill } from '@/design-system'
import { DisplayExercise } from '@/components/workout/DisplayExerciseName'
import { ProgramEditor } from '@/components/coach/ProgramEditor'
import {
  useAddProgramDay,
  useAddProgramExercise,
  useProgram,
  useRemoveProgramExercise,
} from '@/hooks/useCoach'
import { useCreateCoachPrescriptionFromProgramDay } from '@/hooks/useCoachPrescription'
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
import { useWorkoutTemplates } from '@/hooks/useWorkoutTemplates'
import type { Exercise } from '@/lib/graphql/operations'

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
  const createPrescription = useCreateCoachPrescriptionFromProgramDay()
  const addDay = useAddProgramDay()
  const addExercise = useAddProgramExercise()
  const removeExercise = useRemoveProgramExercise()
  const { data: templates = [] } = useWorkoutTemplates()
  const { data: catalogItems = [] } = useCatalogSessionTemplates()
  const importCatalog = useImportCatalogSessionTemplate()
  const assignSession = useAssignProgramSession()
  const updateProgramSession = useUpdateProgramSession()
  const removeProgramSession = useRemoveProgramSession()
  const [dayName, setDayName] = useState('')
  const [activeDayId, setActiveDayId] = useState<string | null>(null)
  const [catalogBusySlug, setCatalogBusySlug] = useState<string | null>(null)
  const updateProgram = useUpdateCoachProgram()
  const [saveError, setSaveError] = useState<string | null>(null)

  const activeDay =
    program?.program_days.find((day) => day.id === activeDayId) ??
    program?.program_days[0] ??
    null

  async function handleAddDay() {
    if (!program || !dayName.trim()) return

    await addDay.mutateAsync({
      programId: program.id,
      name: dayName.trim(),
      sortOrder: program.program_days.length,
    })
    setDayName('')
  }

  async function handleAddExercise(exercise: Exercise) {
    if (!program || !activeDay) return

    await addExercise.mutateAsync({
      programId: program.id,
      programDayId: activeDay.id,
      exerciseId: exercise.id,
      sortOrder: activeDay.program_exercises.length,
      targetSets: 3,
      targetReps: '8-12',
    })
  }

  useExercisePickerConsumer({
    onAdd: handleAddExercise,
  })

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Chargement...</p>
  }

  if (error || !program) {
    return (
      <p className="text-sm text-destructive">
        {error instanceof Error ? error.message : 'Programme introuvable.'}
      </p>
    )
  }

  if (!program.is_template) {
    const durationWeeks = program.duration_weeks ?? 1
    const startDate =
      program.start_date ?? new Date().toISOString().slice(0, 10)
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
      <ProgramEditor
        key={program.id}
        mode="edit"
        initialValues={{
          name: program.name,
          athleteId: program.athlete_id ?? '',
          durationWeeks,
          startDate,
        }}
        headerActions={
          <Button variant="soft" size="sm" className="min-h-11 w-auto" asChild>
            <Link
              to="/coach/programs/$programId/analytics"
              params={{ programId: program.id }}
              search={{}}
            >
              <BarChart3 className="size-4" />
              Analytics
            </Link>
          </Button>
        }
        submitLabel="Enregistrer"
        submitPendingLabel="Enregistrement…"
        submitPending={updateProgram.isPending}
        error={saveError}
        onSubmit={(values) => {
          setSaveError(null)
          if (!values.name.trim() || !values.athleteId) {
            setSaveError('Nom et client requis.')
            return
          }
          updateProgram
            .mutateAsync({ programId: program.id, ...values })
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
          onImportSession: (dayIso) => {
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
            void removeProgramSession.mutateAsync({
              programId: program.id,
              sessionId,
            })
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
              const created = await importCatalog.mutateAsync(slug)
              return created.id
            } finally {
              setCatalogBusySlug(null)
            }
          },
        }}
      />
    )
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/coach/programs">
          <ArrowLeft className="size-4" />
          Programmes
        </Link>
      </Button>

      <PageHeader
        eyebrow="Programme"
        title={program.name}
        description={program.description ?? 'Template de séances'}
      />

      <Card className="rounded-2xl border-border">
        <CardHeader>
          <CardTitle className="font-display font-black">Jours</CardTitle>
          <CardDescription>
            Organisez votre split (ex. Push A, Pull B, Legs).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {program.program_days.map((day) => (
              <Button
                key={day.id}
                variant={activeDay?.id === day.id ? 'pill' : 'soft'}
                size="sm"
                onClick={() => setActiveDayId(day.id)}
              >
                {day.name}
                <Pill tone="default">{day.program_exercises.length}</Pill>
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Nom du jour (ex. Push)"
              value={dayName}
              onChange={(event) => setDayName(event.target.value)}
              className="max-w-xs"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleAddDay()}
              disabled={addDay.isPending}
            >
              <Plus className="size-4" />
              Ajouter un jour
            </Button>
            <Button variant="soft" size="sm" asChild>
              <Link
                to="/coach/programs/$programId/import"
                params={{ programId: program.id }}
                search={{}}
              >
                <FileInput className="size-4" />
                Importer une séance
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {activeDay ? (
        <Card className="rounded-2xl border-border">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="font-display font-black">
                  {activeDay.name}
                </CardTitle>
                <CardDescription>
                  Exercices, séries cibles et notes pour ce jour.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  disabled={
                    createPrescription.isPending ||
                    activeDay.program_exercises.length === 0
                  }
                  onClick={() => {
                    void (async () => {
                      const created = await createPrescription.mutateAsync({
                        program: program!,
                        programDayId: activeDay.id,
                        title: `${program.name} — ${activeDay.name}`,
                      })
                      await navigate({
                        to: '/coach/prescriptions/$prescriptionId',
                        params: { prescriptionId: created.id },
                      })
                    })()
                  }}
                >
                  Préparer séance
                </Button>
                <ExercisePicker
                  context="program"
                  programId={program.id}
                  programDayId={activeDay.id}
                  returnTo={{
                    to: '/coach/programs/$programId',
                    params: { programId: program.id },
                  }}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeDay.program_exercises.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucun exercice — utilisez le bouton Ajouter.
              </p>
            ) : null}
            {activeDay.program_exercises.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
              >
                <div>
                  <p className="font-display font-bold">
                    <DisplayExercise exercise={entry.exercise} className="font-display font-black" />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {entry.target_sets ?? '—'} x {entry.target_reps ?? '—'}
                    {entry.exercise.muscle_group
                      ? ` · ${entry.exercise.muscle_group}`
                      : ''}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    void removeExercise.mutateAsync({
                      programId: program.id,
                      programExerciseId: entry.id,
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <Card className="rounded-2xl border-dashed border-border">
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Ajoutez un jour pour commencer a construire le programme.
          </CardContent>
        </Card>
      )}
    </div>
  )
}
