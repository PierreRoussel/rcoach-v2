import { format } from 'date-fns'

import { isDateInProgramRange, sessionSlotFromDate } from '@/lib/coach/program-builder'

const DAY_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** Jour du builder sérialisé dans l'URL (`yyyy-MM-dd`, heure locale). */
export function toProgramDayIso(date: Date) {
  return format(date, 'yyyy-MM-dd')
}

/** Lit un `yyyy-MM-dd` d'URL ; `null` si absent ou invalide. */
export function parseProgramDayIso(value: unknown): string | null {
  if (typeof value !== 'string' || !DAY_ISO_PATTERN.test(value)) return null
  const date = programDayIsoToDate(value)
  return toProgramDayIso(date) === value ? value : null
}

export function programDayIsoToDate(dayIso: string) {
  const [year, month, day] = dayIso.split('-').map(Number)
  return new Date(year!, month! - 1, day!, 12, 0, 0, 0)
}

/**
 * Créneau (semaine, jour) visé par un import lancé depuis un jour du builder.
 * `null` si le jour est hors de la durée du programme : rien à insérer.
 */
export function resolveProgramImportSlot(
  startDateIso: string,
  durationWeeks: number,
  dayIso: string,
): { weekIndex: number; dayOfWeek: number } | null {
  const parsed = parseProgramDayIso(dayIso)
  if (!parsed) return null
  const date = programDayIsoToDate(parsed)
  if (!isDateInProgramRange(startDateIso, durationWeeks, date)) return null
  return sessionSlotFromDate(startDateIso, date)
}
