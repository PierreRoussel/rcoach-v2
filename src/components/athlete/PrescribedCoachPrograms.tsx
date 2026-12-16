import { Calendar, Play } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { useAssignedCoachPrograms } from '@/hooks/useCoachPrograms'
import { useStartPrescribedSession } from '@/hooks/useStartPrescribedSession'
import {
  scheduledDateForSession,
  sessionTitle,
} from '@/lib/coach/program-builder'
import type { Program, ProgramSession } from '@/lib/graphql/operations'

function formatSessionDate(program: Program, session: ProgramSession) {
  const date = scheduledDateForSession(
    program.start_date,
    session.week_index,
    session.day_of_week,
  )
  if (!date) {
    return `Semaine ${session.week_index + 1}`
  }
  return date.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export function PrescribedCoachPrograms() {
  const { data: programs, isLoading, error } = useAssignedCoachPrograms()
  const { startPrescribedSession, isStarting } = useStartPrescribedSession()

  if (isLoading) {
    return <p className="text-sm text-text2">Chargement du plan coach…</p>
  }

  if (error) {
    return null
  }

  if (!programs?.length) {
    return null
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-5">
      <ProgramsHeader />
      {programs.map((program) => {
        const sessions = [...(program.program_sessions ?? [])].sort((a, b) => {
          const dateA = scheduledDateForSession(
            program.start_date,
            a.week_index,
            a.day_of_week,
          )
          const dateB = scheduledDateForSession(
            program.start_date,
            b.week_index,
            b.day_of_week,
          )
          return (dateA?.getTime() ?? 0) - (dateB?.getTime() ?? 0)
        })

        const upcoming = sessions.filter((session) => {
          const date = scheduledDateForSession(
            program.start_date,
            session.week_index,
            session.day_of_week,
          )
          return !date || date >= today
        })

        return (
          <div key={program.id} className="space-y-2 rounded-xl bg-surface2 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-base font-bold">{program.name}</p>
                <p className="text-xs text-text2">Programme coach</p>
              </div>
              <Pill tone="primary">
                <Calendar className="size-3" />
                {sessions.length} séance(s)
              </Pill>
            </div>
            <ul className="space-y-2">
              {upcoming.slice(0, 5).map((session) => (
                <li
                  key={session.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-semibold">{sessionTitle(session)}</p>
                    <p className="text-xs text-text2">
                      {formatSessionDate(program, session)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    disabled={isStarting}
                    onClick={() => void startPrescribedSession(program, session)}
                  >
                    <Play className="size-4" />
                    Démarrer
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}

function ProgramsHeader() {
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
        Plan coach
      </p>
      <h2 className="text-base font-bold">Séances prescrites</h2>
    </>
  )
}