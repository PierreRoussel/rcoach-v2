import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { fr } from 'date-fns/locale'

import { type CycleRange, cycleDay, cycleProfile, estimateNextPeriod } from '@/lib/cycle/cycle'
import { lastDayOf, withPeriodEnd, withPeriodStart } from '@/lib/cycle/periods'
import { setPrivate, usePrivateStore, type Period } from '@/lib/cycle/private-store'

/** Date locale du téléphone. */
export const keyOf = (date: Date) => format(date, 'yyyy-MM-dd')
export const dayLabel = (key: string, pattern = 'd MMM') => format(parseISO(key), pattern, { locale: fr })

export const rangeLabel = ({ shortest, longest }: CycleRange) =>
  shortest === longest ? `${shortest} jours` : `${shortest} à ${longest} jours`

export function isInPeriod(periods: Period[], key: string) {
  const today = keyOf(new Date())
  return periods.some((p) => key >= p.start && key <= lastDayOf(p, today))
}

export function useCycleView() {
  const state = usePrivateStore()
  const today = keyOf(new Date())
  const periods = [...state.periods].sort((a, b) => b.start.localeCompare(a.start))
  const current = periods.find((p) => p.end == null && lastDayOf(p, today) === today) ?? null
  const input = { starts: periods.map((p) => p.start), today, declared: state.declared, answers: state.gapAnswers }
  const estimate = state.active && state.estimateEnabled && !state.paused ? estimateNextPeriod(input) : null
  const window = estimate?.kind === 'window' ? estimate : null
  const visible = state.active && state.showElsewhere
  return {
    ...state, today, periods, current, estimate, window, visible,
    profile: cycleProfile(input),
    day: cycleDay(input.starts, today),
    /** Jours depuis le début de règles dont la fin n'est pas notée. */
    openDays: periods[0]?.end === null ? differenceInCalendarDays(parseISO(today), parseISO(periods[0].start)) + 1 : null,
    markerFor(key: string): 'noted' | 'estimated' | null {
      if (!visible) return null
      if (isInPeriod(periods, key)) return 'noted'
      return window && !window.wide && key >= today && key >= window.from && key <= window.to ? 'estimated' : null
    },
  }
}

const update = (change: (periods: Period[]) => Period[]) =>
  setPrivate({ periods: change(usePrivateStore.getState().periods) })

export const startPeriod = (key: string) => update((periods) => withPeriodStart(periods, key, keyOf(new Date())))
export const endPeriod = (start: string, end: string) => update((periods) => withPeriodEnd(periods, start, end))

/** Le temps passé en pause n'est pas un cycle : celui qui l'entoure est mis de côté. */
export function setPaused(paused: boolean) {
  const { pausedOn, periods, gapAnswers } = usePrivateStore.getState()
  const today = keyOf(new Date())
  const last = [...periods].sort((a, b) => a.start.localeCompare(b.start)).at(-1)
  const skipped = !paused && pausedOn && pausedOn < today && last ? { [last.start]: 'missed' as const } : {}
  return setPrivate({ paused, pausedOn: paused ? today : null, gapAnswers: { ...gapAnswers, ...skipped } })
}
