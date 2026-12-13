import type { ProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'
import { parseProgramTemplateSnapshot } from '@/lib/coach/program-snapshot'

export type ProgramDurationPresetId = '1m' | '3m' | '6m' | 'custom'

export const PROGRAM_DURATION_PRESETS: Record<
  Exclude<ProgramDurationPresetId, 'custom'>,
  { label: string; weeks: number }
> = {
  '1m': { label: '1 mois', weeks: 4 },
  '3m': { label: '3 mois', weeks: 12 },
  '6m': { label: '6 mois', weeks: 26 },
}

export const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const

export type ProgramSessionSlotInput = {
  weekIndex: number
  dayOfWeek: number
  workoutTemplateId: string
  sortOrder?: number
  templateSnapshot: ProgramTemplateSnapshot
}

export type ProgramSessionRecord = {
  id: string
  week_index: number
  day_of_week: number
  workout_template_id: string
  sort_order: number
  template_snapshot: unknown
}

export function resolveDurationWeeks(
  preset: ProgramDurationPresetId,
  customWeeks?: number,
): number {
  if (preset === 'custom') {
    const weeks = customWeeks ?? 4
    return Math.min(52, Math.max(1, Math.round(weeks)))
  }
  return PROGRAM_DURATION_PRESETS[preset].weeks
}

export function sessionSnapshotFromRecord(
  session: ProgramSessionRecord,
): ProgramTemplateSnapshot | null {
  return parseProgramTemplateSnapshot(session.template_snapshot)
}

export function sessionTitle(
  session: ProgramSessionRecord,
  fallbackName?: string,
): string {
  const snapshot = sessionSnapshotFromRecord(session)
  return snapshot?.name ?? fallbackName ?? 'Séance prescrite'
}

export function scheduledDateForSession(
  startDateIso: string | null | undefined,
  weekIndex: number,
  dayOfWeek: number,
): Date | null {
  if (!startDateIso) {
    return null
  }

  const start = new Date(`${startDateIso}T12:00:00`)
  if (Number.isNaN(start.getTime())) {
    return null
  }

  const startMondayOffset = (start.getDay() + 6) % 7
  const date = new Date(start)
  date.setDate(
    start.getDate() - startMondayOffset + weekIndex * 7 + dayOfWeek,
  )
  return date
}

export function groupSessionsByWeek(
  sessions: ProgramSessionRecord[],
): Map<number, ProgramSessionRecord[]> {
  const map = new Map<number, ProgramSessionRecord[]>()
  for (const session of sessions) {
    const bucket = map.get(session.week_index) ?? []
    bucket.push(session)
    map.set(session.week_index, bucket)
  }

  for (const [week, list] of map) {
    list.sort(
      (a, b) =>
        a.day_of_week - b.day_of_week || a.sort_order - b.sort_order,
    )
    map.set(week, list)
  }

  return map
}