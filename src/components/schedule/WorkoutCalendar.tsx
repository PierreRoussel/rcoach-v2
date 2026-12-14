import { addMonths, format, startOfMonth, subMonths } from 'date-fns'
import { fr } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe'

import {
  createPlanningCalendarComponents,
  sportMarkerClass,
} from '@/components/schedule/PlanningCalendarDay'
import { Calendar } from '@/components/ui/calendar'
import { WeeklyStreakIndicator } from '@/components/schedule/WeeklyStreakBadge'
import type { NutritionDayAggregate } from '@/lib/nutrition/streak'
import {
  markerDatesWithKind,
  type CalendarMarkers,
  type DayMarker,
} from '@/lib/schedule/calendar-markers'
import type { ProgramCalendarDot } from '@/lib/coach/program-builder'
import { cn } from '@/lib/utils'

type MonthTransition = 'forward' | 'backward'

function getMonthEnterClass(
  transition: MonthTransition | null,
  prefersReducedMotion: boolean,
) {
  if (prefersReducedMotion || !transition) {
    return ''
  }

  return transition === 'forward'
    ? 'animate-in fade-in slide-in-from-right-8 duration-300 fill-mode-both'
    : 'animate-in fade-in slide-in-from-left-8 duration-300 fill-mode-both'
}

function usePrefersReducedMotion() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined') {
      return false
    }

    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setPrefersReducedMotion(mediaQuery.matches)

    mediaQuery.addEventListener('change', onChange)
    return () => mediaQuery.removeEventListener('change', onChange)
  }, [])

  return prefersReducedMotion
}

const navButtonClass =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-foreground transition-[transform,background-color] duration-120 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus'

export type WorkoutCalendarProps = {
  markers: CalendarMarkers
  nutritionDays?: Map<string, NutritionDayAggregate>
  showNutrition?: boolean
  mode?: 'compact' | 'full'
  embedded?: boolean
  selected?: Date
  onSelect?: (date: Date | undefined) => void
  month?: Date
  onMonthChange?: (month: Date) => void
  className?: string
  streak?: number
  sessionDots?: Map<string, ProgramCalendarDot[]>
  showLegend?: boolean
  /** Allow @dnd-kit drops on in-range days (program builder). */
  enableDayDrop?: boolean
  dayDropDisabled?: (date: Date) => boolean
  /** Hide chevrons + swipe (multi-month strip). */
  hideMonthNav?: boolean
  heading?: string
}

function CalendarLegend({ showNutrition = false }: { showNutrition?: boolean }) {
  return (
    <div
      className={cn(
        'mt-4 grid gap-x-3 gap-y-2.5 border-t border-line pt-4',
        showNutrition ? 'grid-cols-2' : 'grid-cols-1',
      )}
    >
      {showNutrition ? (
        <>
          <div className="flex items-center gap-2.5 text-[13px] text-text2">
            <span className="flex w-8 shrink-0 justify-center">
              <span className="size-5 rounded-full bg-sage" />
            </span>
            Diète respectée
          </div>
          <div className="flex items-center gap-2.5 text-[13px] text-text2">
            <span className="flex w-8 shrink-0 justify-center">
              <span className="size-5 rounded-full border-[1.5px] border-line-strong box-border" />
            </span>
            Diète non respectée
          </div>
        </>
      ) : null}
      <div className="flex items-center gap-2.5 text-[13px] text-text2">
        <span className="flex w-8 shrink-0 justify-center">
          <span className={cn(sportMarkerClass.done, 'size-2.5')} />
        </span>
        Séance faite
      </div>
      <div className="flex items-center gap-2.5 text-[13px] text-text2">
        <span className="flex w-8 shrink-0 justify-center">
          <span className={cn(sportMarkerClass.planned, 'size-2.5')} />
        </span>
        Séance prévue
      </div>
    </div>
  )
}

export function WorkoutCalendar({
  markers,
  nutritionDays,
  showNutrition = false,
  mode = 'compact',
  embedded = false,
  selected,
  onSelect,
  month: controlledMonth,
  onMonthChange,
  className,
  streak,
  sessionDots,
  showLegend,
  enableDayDrop = false,
  dayDropDisabled,
  hideMonthNav = false,
  heading,
}: WorkoutCalendarProps) {
  const [internalSelected, setInternalSelected] = useState<Date | undefined>(
    onSelect ? selected : (selected ?? new Date()),
  )

  const currentSelected = onSelect ? selected : (selected ?? internalSelected)

  const [internalMonth, setInternalMonth] = useState(
    () => controlledMonth ?? currentSelected ?? new Date(),
  )
  const displayMonth = controlledMonth ?? internalMonth
  const previousSelectedRef = useRef<Date | undefined>(currentSelected)
  const [monthTransition, setMonthTransition] = useState<MonthTransition | null>(null)
  const prefersReducedMotion = usePrefersReducedMotion()
  const monthKey = format(startOfMonth(displayMonth), 'yyyy-MM')
  const monthEnterClass = getMonthEnterClass(monthTransition, prefersReducedMotion)

  const changeMonth = useCallback(
    (target: Date | ((current: Date) => Date)) => {
      const activeMonth = controlledMonth ?? internalMonth
      const nextMonth =
        typeof target === 'function' ? target(activeMonth) : target
      const from = startOfMonth(activeMonth)
      const to = startOfMonth(nextMonth)

      if (from.getTime() !== to.getTime()) {
        setMonthTransition(to > from ? 'forward' : 'backward')
      }

      if (controlledMonth === undefined) {
        setInternalMonth(nextMonth)
      }
      onMonthChange?.(nextMonth)
    },
    [controlledMonth, internalMonth, onMonthChange],
  )

  useEffect(() => {
    if (!currentSelected) {
      previousSelectedRef.current = currentSelected
      return
    }

    const selectedChanged =
      previousSelectedRef.current?.getTime() !== currentSelected.getTime()
    previousSelectedRef.current = currentSelected

    if (!selectedChanged) {
      return
    }

    const selectedMonth = startOfMonth(currentSelected)
    const activeMonth = startOfMonth(displayMonth)

    if (selectedMonth.getTime() === activeMonth.getTime()) {
      return
    }

    if (controlledMonth !== undefined) {
      const from = startOfMonth(displayMonth)
      const to = startOfMonth(selectedMonth)
      if (from.getTime() !== to.getTime()) {
        setMonthTransition(to > from ? 'forward' : 'backward')
      }
      onMonthChange?.(selectedMonth)
      return
    }

    changeMonth(selectedMonth)
  }, [changeMonth, controlledMonth, currentSelected, displayMonth, onMonthChange])

  const modifiers = useMemo(
    () => ({
      done: markerDatesWithKind(markers, 'done'),
      planned: markerDatesWithKind(markers, 'planned'),
      missed: markerDatesWithKind(markers, 'missed'),
    }),
    [markers],
  )

  const planningComponents = useMemo(
    () =>
      createPlanningCalendarComponents({
        markers,
        nutritionDays,
        showNutrition,
        compact: mode === 'compact',
        sessionDots,
        enableDayDrop,
        dayDropDisabled,
      }),
    [
      markers,
      nutritionDays,
      showNutrition,
      mode,
      sessionDots,
      enableDayDrop,
      dayDropDisabled,
    ],
  )

  function handleSelect(date: Date | undefined) {
    if (onSelect) {
      onSelect(date)
      return
    }

    setInternalSelected(date)
  }

  const goToPreviousMonth = useCallback(() => {
    changeMonth((month) => subMonths(month, 1))
  }, [changeMonth])

  const goToNextMonth = useCallback(() => {
    changeMonth((month) => addMonths(month, 1))
  }, [changeMonth])

  const { dragOffset, isDraggingHorizontal, swipeProps } = useHorizontalSwipe({
    onSwipeLeft: hideMonthNav ? () => undefined : goToNextMonth,
    onSwipeRight: hideMonthNav ? () => undefined : goToPreviousMonth,
    disabled: hideMonthNav,
  })

  return (
    <div className={cn('w-full', !embedded && 'space-y-4', className)}>
      <section
        aria-labelledby={mode === 'full' ? 'planning-month-heading' : undefined}
        className={cn(
          'relative w-full overflow-hidden rounded-[20px] bg-surface p-4',
          embedded && 'rounded-none bg-transparent p-0',
        )}
      >
        {mode === 'full' ? (
          <h2
            id="planning-month-heading"
            className="mb-3 text-base font-bold text-foreground"
          >
            {heading ?? 'Vue du mois'}
          </h2>
        ) : null}

        {streak != null ? (
          <div className="mb-3 flex justify-end">
            <WeeklyStreakIndicator streak={streak} />
          </div>
        ) : null}

        <div className="relative mb-4 flex items-center justify-between gap-2">
          {hideMonthNav ? (
            <span className="size-11 shrink-0" aria-hidden />
          ) : (
            <button
              type="button"
              className={navButtonClass}
              aria-label="Mois précédent"
              onClick={goToPreviousMonth}
            >
              <ChevronLeft className="size-5" strokeWidth={1.75} />
            </button>
          )}
          <h3
            key={monthKey}
            className={cn(
              'min-w-0 flex-1 truncate px-1 text-center text-base font-bold capitalize text-foreground',
              !hideMonthNav && monthEnterClass,
            )}
          >
            {format(displayMonth, 'MMMM yyyy', { locale: fr })}
          </h3>
          {hideMonthNav ? (
            <span className="size-11 shrink-0" aria-hidden />
          ) : (
            <button
              type="button"
              className={navButtonClass}
              aria-label="Mois suivant"
              onClick={goToNextMonth}
            >
              <ChevronRight className="size-5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        <div
          {...(hideMonthNav ? {} : swipeProps)}
          className="touch-pan-y overflow-hidden select-none"
          aria-label={
            hideMonthNav
              ? undefined
              : 'Glisser horizontalement pour changer de mois'
          }
        >
          <div
            key={monthKey}
            className={cn(
              !hideMonthNav && monthEnterClass,
              !hideMonthNav &&
                !isDraggingHorizontal &&
                'transition-transform duration-300 ease-out',
            )}
            style={
              !hideMonthNav && dragOffset !== 0
                ? { transform: `translateX(${dragOffset}px)` }
                : undefined
            }
          >
            <Calendar
              mode="single"
              month={displayMonth}
              onMonthChange={hideMonthNav ? undefined : changeMonth}
              selected={currentSelected}
              onSelect={handleSelect}
              locale={fr}
              modifiers={modifiers}
              components={planningComponents}
              formatters={{
                formatWeekdayName: (date) =>
                  format(date, 'EEEEEE', { locale: fr }).toUpperCase(),
              }}
              className="relative border-0 bg-transparent p-0"
              classNames={{
                week: 'mt-0.5 grid w-full grid-cols-7',
                day: 'group/day',
              }}
            />
          </div>
        </div>

        {mode === 'full' && (showLegend ?? true) ? (
          <CalendarLegend showNutrition={showNutrition} />
        ) : null}
      </section>
    </div>
  )
}

export function formatDayMarkerTitle(_marker: DayMarker | undefined, date: Date) {
  return format(date, 'EEEE d MMMM', { locale: fr })
}

export function getDayMarker(
  markers: CalendarMarkers,
  date: Date,
): DayMarker | undefined {
  const key = format(date, 'yyyy-MM-dd')
  return markers.get(key)
}
