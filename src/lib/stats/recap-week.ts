/** Semaine du récap (SPEC-ATH-025) : dates seules, pour ne rien charger d'autre sur l'accueil. */
import { addDays, format, startOfWeek } from 'date-fns'
import { fr } from 'date-fns/locale'

import { toDateKey } from '@/lib/nutrition/dates'

const mondayOf = (date: Date) => startOfWeek(date, { weekStartsOn: 1 })

/** Offre gratuite : la semaine en cours et les 3 précédentes, toujours dans les 28 jours de l'historique. */
export const FREE_WEEK_RECAP_PAST_WEEKS = 3

export type RecapWeek = {
  start: Date
  /** Lundi suivant, exclu. */
  end: Date
  previousStart: Date
  startKey: string
  dayKeys: string[]
  isCurrent: boolean
  /** 0 : en cours, 1 : semaine dernière… */
  weeksAgo: number
}

/** Semaine locale du `?week=` ; valeur absente, invalide ou future : semaine en cours. */
export function resolveRecapWeek(param: unknown, now: Date): RecapWeek {
  const current = mondayOf(now)
  let start = current
  const match = typeof param === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(param) : null
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    if (toDateKey(date) === param && mondayOf(date) <= current) start = mondayOf(date)
  }
  return {
    start,
    end: addDays(start, 7),
    previousStart: addDays(start, -7),
    startKey: toDateKey(start),
    dayKeys: Array.from({ length: 7 }, (_, index) => toDateKey(addDays(start, index))),
    isCurrent: start.getTime() === current.getTime(),
    // Arrondi : une semaine de changement d'heure dure 167 ou 169 h.
    weeksAgo: Math.round((current.getTime() - start.getTime()) / (7 * 86_400_000)),
  }
}

/** « 21 – 27 déc. 2026 », « 28 déc. 2026 – 3 janv. 2027 ». */
export function weekStoryLabel(week: RecapWeek): string {
  const last = addDays(week.start, 6)
  const sameYear = week.start.getFullYear() === last.getFullYear()
  const sameMonth = sameYear && week.start.getMonth() === last.getMonth()
  const pattern = sameMonth ? 'd' : sameYear ? 'd MMM' : 'd MMM yyyy'
  return `${format(week.start, pattern, { locale: fr })} – ${format(last, 'd MMM yyyy', { locale: fr })}`
}
