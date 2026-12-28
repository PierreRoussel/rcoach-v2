import { addDays, format, getISODay, parseISO } from 'date-fns'

export const MAX_DATES_PER_PUBLICATION = 26

/** 1 = lundi … 7 = dimanche. */
export const WEEKDAYS = [
  { day: 1, short: 'Lun.', label: 'Lundi' },
  { day: 2, short: 'Mar.', label: 'Mardi' },
  { day: 3, short: 'Mer.', label: 'Mercredi' },
  { day: 4, short: 'Jeu.', label: 'Jeudi' },
  { day: 5, short: 'Ven.', label: 'Vendredi' },
  { day: 6, short: 'Sam.', label: 'Samedi' },
  { day: 7, short: 'Dim.', label: 'Dimanche' },
] as const

function toDate(dateKey: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null
  const date = parseISO(`${dateKey}T12:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

export function isoWeekday(dateKey: string): number | null {
  const date = toDate(dateKey)
  return date ? getISODay(date) : null
}

/**
 * Les `count` premières dates à partir de `firstDate`, aux jours choisis.
 * Des dates de calendrier, sans heure : 19 h reste 19 h au changement d'heure.
 */
export function weeklyDates(firstDate: string, weekdays: number[], count: number): string[] {
  const start = toDate(firstDate)
  if (!start || weekdays.length === 0) return []
  const total = Math.min(Math.max(0, count), MAX_DATES_PER_PUBLICATION)
  const dates: string[] = []
  for (let offset = 0; dates.length < total; offset += 1) {
    const day = addDays(start, offset)
    if (weekdays.includes(getISODay(day))) dates.push(format(day, 'yyyy-MM-dd'))
  }
  return dates
}

/** Dates qui prolongent une série : mêmes jours de la semaine, après la dernière séance. */
export function extensionDates(existing: string[], count: number, today: string): string[] {
  const sorted = [...existing].sort()
  const last = sorted.at(-1)
  if (!last) return []
  // Le rythme se lit sur les dernières semaines : une série peut avoir changé de jour.
  const recentStart = format(addDays(parseISO(`${last}T12:00:00`), -13), 'yyyy-MM-dd')
  const weekdays = [
    ...new Set(sorted.filter((date) => date >= recentStart).map((date) => isoWeekday(date)!)),
  ]
  const dayAfterLast = format(addDays(parseISO(`${last}T12:00:00`), 1), 'yyyy-MM-dd')
  const tomorrow = format(addDays(parseISO(`${today}T12:00:00`), 1), 'yyyy-MM-dd')
  return weeklyDates(dayAfterLast > tomorrow ? dayAfterLast : tomorrow, weekdays, count)
}

const dayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

/** « mardi 5 janvier ». */
export function formatDateKey(dateKey: string, options: { year?: boolean } = {}): string {
  const date = toDate(dateKey)
  if (!date) return ''
  const label = dayFormat.format(date).replace(/ 1 /, ' 1er ')
  return options.year ? `${label} ${date.getFullYear()}` : label
}

/** « le mardi », « le lundi et le jeudi ». */
export function formatWeekdays(dates: string[]): string {
  const days = [...new Set(dates.map(isoWeekday))].filter((day): day is number => day !== null).sort()
  const names = days.map((day) => `le ${WEEKDAYS[day - 1].label.toLowerCase()}`)
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} et ${names.at(-1)}`
}
