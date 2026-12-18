import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { ArrowLeft } from 'lucide-react'

import { SessionImportFlow } from '@/components/session-import/SessionImportFlow'
import { Button } from '@/components/ui/button'
import { useAddProgramDayFromTemplate, useProgram } from '@/hooks/useCoach'
import { useAssignProgramSession } from '@/hooks/useCoachPrograms'
import {
  parseProgramDayIso,
  programDayIsoToDate,
  resolveProgramImportSlot,
} from '@/lib/coach/program-session-import'
import { localTodayIso } from '@/lib/coach/program-builder'
import { programDayImportScope } from '@/lib/session-import/import-scope'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/coach/programs/$programId_/import')({
  validateSearch: (search: Record<string, unknown>): { day?: string } => {
    const day = parseProgramDayIso(search.day)
    return day ? { day } : {}
  },
  component: ProgramSessionImportPage,
})

/** Import de séance depuis un jour du builder : même flux que l'app, puis insertion dans le jour. */
function ProgramSessionImportPage() {
  const { programId } = Route.useParams()
  const { day } = Route.useSearch()
  const navigate = useNavigate()
  const { data: program, isLoading, error } = useProgram(programId)
  const assignSession = useAssignProgramSession()
  const addDayFromTemplate = useAddProgramDayFromTemplate()

  const backLink = (
    <Button variant="ghost" size="sm" asChild>
      <Link to="/coach/programs/$programId" params={{ programId }} search={day ? { day } : {}}>
        <ArrowLeft className="size-4" />
        Retour au programme
      </Link>
    </Button>
  )

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Chargement…</p>
  }

  if (error || !program) {
    return (
      <p className="text-sm text-destructive">
        {describeActionError(error, 'Programme introuvable.')}
      </p>
    )
  }

  if (program.is_template) {
    return (
      <div className="mx-auto max-w-3xl">
        <SessionImportFlow
          backLink={backLink}
          description={`${program.name} · nouveau jour`}
          draftScope={programDayImportScope(program.id, 'template')}
          onSaved={async (templateId) => {
            await addDayFromTemplate.mutateAsync({
              programId: program.id,
              workoutTemplateId: templateId,
              sortOrder: program.program_days.length,
            })
            await navigate({
              to: '/coach/programs/$programId',
              params: { programId: program.id },
              search: {},
            })
          }}
        />
      </div>
    )
  }

  const slot =
    day
      ? resolveProgramImportSlot(
          program.start_date ?? localTodayIso(),
          program.duration_weeks ?? 1,
          day,
        )
      : null

  if (!day || !slot) {
    return (
      <div className="space-y-4">
        {backLink}
        <p className="text-sm text-text2">
          Choisissez d’abord un jour compris dans la durée du programme, puis relancez l’import.
        </p>
      </div>
    )
  }

  const dayLabel = format(programDayIsoToDate(day), 'EEEE d MMMM', { locale: fr })

  return (
    <div className="mx-auto max-w-3xl">
      <SessionImportFlow
        backLink={backLink}
        description={`${program.name} · ajout au ${dayLabel}`}
        draftScope={programDayImportScope(program.id, day)}
        onSaved={async (templateId) => {
          await assignSession.mutateAsync({
            programId: program.id,
            weekIndex: slot.weekIndex,
            dayOfWeek: slot.dayOfWeek,
            workoutTemplateId: templateId,
          })
          await navigate({
            to: '/coach/programs/$programId',
            params: { programId: program.id },
            search: { day },
          })
        }}
      />
    </div>
  )
}
