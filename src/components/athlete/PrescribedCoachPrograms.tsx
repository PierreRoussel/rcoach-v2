import { Calendar, Check, Play } from 'lucide-react'
import { useMemo } from 'react'

import { Button } from '@/components/ui/button'
import { Pill } from '@/design-system'
import { useAssignedCoachPrograms, useCoachProgramProgress } from '@/hooks/useCoachPrograms'
import { useStartPrescribedSession } from '@/hooks/useStartPrescribedSession'
import {
  scheduledDateForSession,
  sessionTitle,
} from '@/lib/coach/program-builder'
import {
  ATHLETE_SESSION_STATUS_LABELS,
  classifyProgramSessions,
  pickVisibleSessions,
} from '@/lib/coach/athlete-program-sessions'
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
  const { data: programs, isLoading, error, refetch, isRefetching } = useAssignedCoachPrograms()
  const programIds = useMemo(() => (programs ?? []).map((program) => program.id), [programs])
  const { data: progress } = useCoachProgramProgress(programIds)
  const { startPrescribedSession, isStarting } = useStartPrescribedSession()

  const doneSessionIds = useMemo(
    () =>
      new Set(
        (progress ?? [])
          .map((workout) => workout.program_session_id)
          .filter((id): id is string => Boolean(id)),
      ),
    [progress],
  )

  if (isLoading) {
    return <p className="text-sm text-text2">Chargement du plan coach…</p>
  }

  if (error) {
    // P2-06 : l'erreur n'est plus avalée.
    return (
      <section className="space-y-2 rounded-[20px] bg-surface p-5" role="alert">
        <ProgramsHeader />
        <p className="text-sm text-text2">Impossible de charger le plan de votre coach.</p>
        <Button
          type="button"
          variant="soft"
          size="sm"
          disabled={isRefetching}
          onClick={() => void refetch()}
        >
          Réessayer
        </Button>
      </section>
    )
  }

  if (!programs?.length) {
    return null
  }

  const now = new Date()

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-5">
      <ProgramsHeader />
      {programs.map((program) => {
        const sessions = program.program_sessions ?? []
        const visible = pickVisibleSessions(
          classifyProgramSessions(program.start_date, sessions, doneSessionIds, now),
          now,
        )
        const doneCount = sessions.filter((session) => doneSessionIds.has(session.id)).length
        const coachName = program.coach?.display_name

        return (
          <div key={program.id} className="space-y-2 rounded-xl bg-surface2 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-base font-bold">{program.name}</p>
                <p className="text-xs text-text2">
                  {coachName ? `Par ${coachName}` : 'Programme coach'}
                </p>
              </div>
              <Pill tone="primary">
                <Calendar className="size-3" />
                {doneCount}/{sessions.length} faite(s)
              </Pill>
            </div>
            <ul className="space-y-2">
              {visible.map(({ session, status }) => (
                <li
                  key={session.id}
                  data-status={status}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-semibold">{sessionTitle(session)}</p>
                    <p className="text-xs text-text2">
                      {formatSessionDate(program, session)}
                      {status === 'missed' || status === 'today'
                        ? ` · ${ATHLETE_SESSION_STATUS_LABELS[status]}`
                        : null}
                    </p>
                  </div>
                  {status === 'done' ? (
                    <Pill tone="secondary">
                      <Check className="size-3" />
                      {ATHLETE_SESSION_STATUS_LABELS.done}
                    </Pill>
                  ) : (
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
                  )}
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