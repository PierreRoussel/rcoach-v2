import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'

import { MIN_CYCLE_DAYS, usualPeriodDays } from '@/lib/cycle/cycle'
import type { Period } from '@/lib/cycle/private-store'

const shift = (key: string, days: number) => format(addDays(parseISO(key), days), 'yyyy-MM-dd')
const daysBetween = (from: string, to: string) => differenceInCalendarDays(parseISO(to), parseISO(from))

export const sortPeriods = (periods: Period[]) => [...periods].sort((a, b) => a.start.localeCompare(b.start))

/** Règles sans fin notée : jusqu'à aujourd'hui, 15 jours au plus (fin sans doute oubliée). */
export function lastDayOf(period: Period, today: string) {
  if (period.end) return period.end
  const limit = shift(period.start, MIN_CYCLE_DAYS - 1)
  return today < limit ? today : limit
}

/** Règles déjà notées peu avant ce jour : on les prolonge au lieu d'en créer de nouvelles. */
export function periodToExtend(periods: Period[], key: string) {
  return periods.find((period) => {
    const gap = daysBetween(period.start, key)
    return period.end != null && key > period.end && gap < MIN_CYCLE_DAYS
  })
}

export function withPeriodStart(periods: Period[], key: string, today: string): Period[] {
  // Règles notées peu après ce jour : elles ont simplement commencé plus tôt.
  const next = periods.find((period) => {
    const gap = daysBetween(key, period.start)
    return gap > 0 && gap < MIN_CYCLE_DAYS
  })
  if (next) return periods.map((period) => (period === next ? { ...period, start: key } : period))
  // Règles passées : sa durée habituelle ; sinon ce seul jour, qu'elle prolonge depuis le calendrier.
  const usualEnd = shift(key, (usualPeriodDays(periods) ?? 1) - 1)
  const end = key === today ? null : usualEnd < today ? usualEnd : today
  // Une fin oubliée sur des règles plus anciennes est fermée à sa durée habituelle.
  const closed = periods.map((period) =>
    period.end == null && period.start < key
      ? { ...period, end: shift(period.start, (usualPeriodDays(periods) ?? 1) - 1) }
      : period,
  )
  return sortPeriods([...closed, { start: key, end }])
}

export const withPeriodEnd = (periods: Period[], start: string, end: string) =>
  periods.map((period) => (period.start === start ? { ...period, end } : period))

/** Message d'erreur d'une correction, ou `null` si elle est possible. */
export function periodError(others: Period[], next: Period, today: string): string | null {
  if (!next.start) return 'Indiquez le premier jour.'
  if (next.start > today || (next.end ?? '') > today) return 'Choisissez une date passée ou aujourd’hui.'
  if (next.end && next.end < next.start) return 'La fin doit être après le début.'
  if (!next.end && others.some((other) => other.start > next.start)) return 'Indiquez le dernier jour de ces règles.'
  const clash = others.find(
    (other) =>
      Math.abs(daysBetween(other.start, next.start)) < MIN_CYCLE_DAYS ||
      (next.start <= lastDayOf(other, today) && lastDayOf(next, today) >= other.start),
  )
  if (clash) return 'D’autres règles sont déjà notées tout près de ces dates. Corrigez-les d’abord.'
  return null
}
