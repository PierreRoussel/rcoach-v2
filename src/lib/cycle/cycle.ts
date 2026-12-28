/**
 * Estimation des prochaines règles, propre à chaque personne : elle ne part que de ses cycles notés et de ce
 * qu'elle déclare. Aucune durée « moyenne » n'est supposée, aucune notion de phase ni de fertilité.
 */
/** Deux débuts plus proches sont un même épisode (saignement interrompu, double saisie). */
export const MIN_CYCLE_DAYS = 15
/** Au-delà : arrêt du suivi, grossesse, oublis répétés. L'historique repart de zéro. */
export const BREAK_DAYS = 90
export const HISTORY_CYCLES = 6
/** Cycles notés à partir desquels ils remplacent la durée déclarée. */
export const MIN_CYCLES_FOR_ESTIMATE = 3
/** Un cycle aussi long par rapport aux siens peut cacher un oubli : on pose la question. */
export const SUSPECT_RATIO = 1.6
/** Au-delà, la fourchette se lit en toutes lettres et ne remplit pas le calendrier. */
export const WIDE_WINDOW_DAYS = 14
export const MISSING_PERIOD_DAYS = 90
const DAY = 86_400_000

const toDay = (key: string) => Math.round(Date.parse(`${key}T00:00:00Z`) / DAY)
const toKey = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)

export type CycleRange = { shortest: number; longest: number }
/** Réponse à « Avez-vous oublié d'en noter ? », rangée par début de cycle. */
export type GapAnswers = Record<string, 'missed' | 'real'>
export type CycleGap = { from: string; to: string; days: number }
export type CycleProfile = { lengths: number[]; range: CycleRange | null; source: 'noted' | 'declared' | null; gap: CycleGap | null }
export type CycleInput = { starts: string[]; today: string; declared?: CycleRange | null; answers?: GapAnswers }

export type CycleEstimate =
  | { kind: 'none'; reason: 'no_period' | 'not_enough' | 'overdue' }
  | { kind: 'window'; from: string; to: string; wide: boolean; source: 'noted' | 'declared' }

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/** Débuts valides, passés et triés ; un début à moins de 15 jours du précédent est rattaché à celui-ci. */
export function normalizeStarts(starts: string[], today: string): number[] {
  const limit = toDay(today)
  const days = [...new Set(starts.map(toDay))].filter((d) => Number.isFinite(d) && d <= limit).sort((a, b) => a - b)
  const kept: number[] = []
  for (const day of days) if (!kept.length || day - kept.at(-1)! >= MIN_CYCLE_DAYS) kept.push(day)
  return kept
}

/** Ses 6 derniers cycles, et l'éventuel cycle long sur lequel lui poser la question. */
export function cycleProfile({ starts, today, declared = null, answers = {} }: CycleInput): CycleProfile {
  const days = normalizeStarts(starts, today)
  const all = days.slice(1).map((day, i) => ({ from: toKey(days[i]!), to: toKey(day), days: day - days[i]! }))
  const lastBreak = all.reduce((found, cycle, i) => (cycle.days > BREAK_DAYS ? i : found), -1)
  const cycles = all.slice(lastBreak + 1).filter((cycle) => answers[cycle.from] !== 'missed')
  let gap: CycleGap | null = null
  const kept = cycles.filter((cycle, i) => {
    if (answers[cycle.from] === 'real') return true
    const others = cycles.filter((_, j) => j !== i).map((other) => other.days)
    const usual = declared ? declared.longest : others.length >= 2 ? median(others) : null
    if (usual == null || cycle.days <= usual * SUSPECT_RATIO) return true
    gap = cycle
    return false
  })
  const lengths = kept.map((cycle) => cycle.days).slice(-HISTORY_CYCLES)
  const enough = lengths.length >= MIN_CYCLES_FOR_ESTIMATE
  const known = enough ? lengths : declared ? [declared.shortest, declared.longest, ...lengths] : []
  return {
    lengths,
    range: known.length ? { shortest: Math.min(...known), longest: Math.max(...known) } : null,
    source: enough ? 'noted' : declared ? 'declared' : null,
    gap,
  }
}

/** De son cycle le plus court à son plus long. La marge suit ses propres écarts et diminue avec le nombre de cycles notés. */
export function estimateNextPeriod(input: CycleInput): CycleEstimate {
  const last = normalizeStarts(input.starts, input.today).at(-1)
  if (last == null) return { kind: 'none', reason: 'no_period' }
  const { range, source, lengths } = cycleProfile(input)
  if (!range || !source) return { kind: 'none', reason: 'not_enough' }
  const least = lengths.length >= HISTORY_CYCLES ? 1 : 2
  const margin = source === 'noted' ? Math.max(least, Math.round(((range.longest - range.shortest) * 1.5) / lengths.length)) : least
  const from = last + range.shortest - margin
  const to = last + range.longest + margin
  if (toDay(input.today) > to) return { kind: 'none', reason: 'overdue' }
  return { kind: 'window', from: toKey(from), to: toKey(to), wide: to - from + 1 > WIDE_WINDOW_DAYS, source }
}

/** Jour du cycle, 1 = premier jour des règles. null au-delà de 90 jours : l'information n'a plus de sens. */
export function cycleDay(starts: string[], today: string): number | null {
  const last = normalizeStarts(starts, today).at(-1)
  if (last == null) return null
  const n = toDay(today) - last + 1
  return n <= BREAK_DAYS ? n : null
}

/** Durée habituelle de ses règles terminées, en jours. null tant qu'elle n'en a noté aucune. */
export function usualPeriodDays(periods: { start: string; end: string | null }[]): number | null {
  const lengths = periods.flatMap((p) => (p.end ? [{ start: p.start, days: toDay(p.end) - toDay(p.start) + 1 }] : []))
    .filter((p) => p.days > 0)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(-HISTORY_CYCLES)
  return lengths.length ? Math.round(median(lengths.map((p) => p.days))) : null
}

export function shouldSuggestMedicalAdvice(
  starts: string[], today: string, settings: { estimateEnabled: boolean; paused: boolean },
): boolean {
  if (!settings.estimateEnabled || settings.paused) return false
  const last = normalizeStarts(starts, today).at(-1)
  return last != null && toDay(today) - last > MISSING_PERIOD_DAYS
}
