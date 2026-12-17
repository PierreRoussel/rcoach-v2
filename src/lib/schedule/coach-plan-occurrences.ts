import { format, startOfDay } from 'date-fns'

import { scheduledDateForSession, sessionTitle } from '@/lib/coach/program-builder'
import type { Program } from '@/lib/graphql/operations'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'

/**
 * Occurrences des séances du plan coach (program_sessions) entre deux dates,
 * pour le planning, l'accueil et les rappels de l'athlète (audit P1-04).
 * Les séances déjà réalisées (`doneSessionIds`) sont exclues.
 */
export function coachProgramOccurrences(
  programs: Program[],
  rangeStart: Date,
  rangeEnd: Date,
  doneSessionIds: ReadonlySet<string> = new Set(),
): ScheduleOccurrence[] {
  const start = startOfDay(rangeStart).getTime()
  const end = startOfDay(rangeEnd).getTime()
  const occurrences: ScheduleOccurrence[] = []

  for (const program of programs) {
    for (const session of program.program_sessions ?? []) {
      if (doneSessionIds.has(session.id)) continue
      const date = scheduledDateForSession(program.start_date, session.week_index, session.day_of_week)
      if (!date) continue
      const day = startOfDay(date).getTime()
      if (day < start || day > end) continue
      const title = sessionTitle(session, program.name)
      occurrences.push({
        date: format(date, 'yyyy-MM-dd'),
        sessionId: `coach:${session.id}`,
        title,
        workoutTemplateId: null,
        workoutTemplateName: title,
        timeLocal: session.time_local ?? null,
        coachProgram: { program: { id: program.id, name: program.name }, session },
      })
    }
  }

  return occurrences.sort(
    (a, b) => a.date.localeCompare(b.date) || (a.timeLocal ?? '').localeCompare(b.timeLocal ?? ''),
  )
}

/** Première occurrence d'aujourd'hui ou après, la plus proche entre plusieurs sources. */
export function earliestOccurrence(
  ...candidates: Array<ScheduleOccurrence | null | undefined>
): ScheduleOccurrence | null {
  return (
    candidates
      .filter((item): item is ScheduleOccurrence => Boolean(item))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || (a.timeLocal ?? '').localeCompare(b.timeLocal ?? ''),
      )[0] ?? null
  )
}
