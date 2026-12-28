import { BREAK_DAYS, normalizeStarts } from '@/lib/cycle/cycle'
import { NOTHING_TO_REPORT, SYMPTOMS } from '@/lib/cycle/symptoms'

const DAY = 86_400_000
const MIN_CYCLES = 3
const MIN_SHARE = 0.6
const MIN_RATIO = 2

export type Habit = {
  symptom: string
  when: 'start' | 'before'
  cyclesWith: number
  cycles: number
  /** Jours notés dans le reste du cycle. */
  restNoted: number
  restDays: number
}

const WINDOWS = { start: 3, before: 5 } as const

/** Ce qu'elle a noté, décrit sans rien prédire. Seulement dans des cycles complets. */
export function findHabits(starts: string[], symptoms: Record<string, string[]>, today: string): Habit[] {
  const days = normalizeStarts(starts, today)
  const cycles = days.slice(1)
    .map((end, i) => ({ start: days[i]!, end }))
    .filter((cycle) => cycle.end - cycle.start <= BREAK_DAYS)
    .slice(-6)
  if (cycles.length < MIN_CYCLES) return []
  const noted = (day: number, symptom: string) =>
    symptoms[new Date(day * DAY).toISOString().slice(0, 10)]?.includes(symptom) ?? false

  return SYMPTOMS.filter((name) => name !== NOTHING_TO_REPORT).flatMap((symptom) => {
    const found = (['start', 'before'] as const).map((when): Habit & { ratio: number } => {
      let cyclesWith = 0, near = 0, nearDays = 0, restNoted = 0, restDays = 0
      for (const { start, end } of cycles) {
        const before = near
        for (let day = start; day < end; day += 1) {
          const inside = when === 'start' ? day < start + WINDOWS.start : day >= end - WINDOWS.before
          if (inside) { nearDays += 1; near += Number(noted(day, symptom)) }
          else { restDays += 1; restNoted += Number(noted(day, symptom)) }
        }
        if (near > before) cyclesWith += 1
      }
      const rest = restNoted / restDays
      return { symptom, when, cyclesWith, cycles: cycles.length, restNoted, restDays, ratio: rest ? near / nearDays / rest : Infinity }
    }).filter((habit) => habit.cyclesWith >= MIN_CYCLES && habit.cyclesWith / habit.cycles >= MIN_SHARE && habit.ratio >= MIN_RATIO)
    const best = found.sort((a, b) => b.cyclesWith - a.cyclesWith || b.ratio - a.ratio)[0]
    if (!best) return []
    const { ratio: _ratio, ...habit } = best
    return [habit]
  })
}

export const habitText = ({ when, cyclesWith, cycles, restNoted, restDays }: Habit) =>
  `${when === 'start' ? 'Les 3 premiers jours' : 'Les 5 jours avant vos règles'} : ${cyclesWith} cycles sur ${cycles}. Reste du temps : ${restNoted} ${restNoted > 1 ? 'jours' : 'jour'} sur ${restDays}.`

