import type { ScheduledSessionRecord } from '@/lib/graphql/operations'

export const SCHEDULE_WEEKDAY_OPTIONS = [
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mer' },
  { value: 4, label: 'Jeu' },
  { value: 5, label: 'Ven' },
  { value: 6, label: 'Sam' },
  { value: 7, label: 'Dim' },
] as const

export function describeScheduledSession(session: ScheduledSessionRecord): string {
  if (session.recurrence_type === 'once') {
    return `Le ${session.scheduled_date ?? session.start_date}`
  }

  const labels = SCHEDULE_WEEKDAY_OPTIONS.filter((day) =>
    session.weekdays?.includes(day.value),
  )
    .map((day) => day.label)
    .join(', ')

  if (session.recurrence_type === 'aba') {
    const nameA = session.workout_template?.name ?? 'A'
    const nameB = session.workout_template_b?.name ?? 'B'
    return `Alterne ${labels || 'chaque semaine'} · ${nameA} / ${nameB}`
  }

  return `Chaque ${labels || 'semaine'}`
}
