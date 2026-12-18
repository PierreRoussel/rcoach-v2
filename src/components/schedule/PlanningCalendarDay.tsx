import { useDroppable } from '@dnd-kit/core'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import * as React from 'react'
import type { DayButtonProps, DayProps, WeekdayProps } from 'react-day-picker'

import type { NutritionDayAggregate } from '@/lib/nutrition/streak'
import {
  PROGRAM_SESSION_DOT_CLASS,
  programDayDropId,
  type ProgramCalendarDot,
} from '@/lib/coach/program-builder'
import {
  type CalendarMarkers,
  type DayMarkerKind,
} from '@/lib/schedule/calendar-markers'
import { cn } from '@/lib/utils'

const NUMBER_SLOT =
  'flex size-8 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold leading-none tabular-nums'
const SPORT_SLOT = 'flex size-2 shrink-0 items-center justify-center'

export const sportMarkerClass = {
  done: 'size-2 rounded-full bg-sage',
  planned:
    'size-2 rounded-full border-[1.5px] border-accent-ui bg-transparent box-border',
  missed: 'size-2 rounded-full bg-transparent',
} as const

function capitalizeFr(value: string) {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function nutritionDiskClass(
  nutrition: NutritionDayAggregate | undefined,
  showNutrition: boolean,
  highlight: boolean,
  outside: boolean,
) {
  if (outside || highlight || !showNutrition || !nutrition?.hasLogs) {
    return null
  }

  if (nutrition.status === 'on_target') {
    return 'bg-sage font-bold text-bg'
  }

  return 'border-[1.5px] border-line-strong'
}

function SportDayMarker({ kind }: { kind: DayMarkerKind | null }) {
  if (kind === 'done') {
    return <span className={sportMarkerClass.done} />
  }

  if (kind === 'planned') {
    return <span className={sportMarkerClass.planned} />
  }

  return null
}

export function buildPlanningDayAriaLabel(options: {
  date: Date
  outside?: boolean
  today?: boolean
  nutrition?: NutritionDayAggregate
  showNutrition?: boolean
  sportKind: DayMarkerKind | null
  sessionDots?: ProgramCalendarDot[]
}) {
  const { date, outside, today, nutrition, showNutrition, sportKind, sessionDots } =
    options

  if (outside) {
    return String(date.getDate())
  }

  const parts = [capitalizeFr(format(date, 'EEEE d MMMM', { locale: fr }))]

  if (showNutrition && nutrition?.hasLogs) {
    parts.push(
      nutrition.status === 'on_target'
        ? 'diète respectée'
        : 'diète non respectée',
    )
  }

  if (sessionDots && sessionDots.length > 0) {
    parts.push(sessionDots.map((dot) => dot.label).join(', '))
  } else if (sportKind === 'done') {
    parts.push('séance faite')
  } else if (sportKind === 'planned') {
    parts.push('séance prévue')
  }

  if (today) {
    parts.push("aujourd'hui")
  }

  return parts.join(', ')
}

export function PlanningCalendarDay({
  className,
  children,
  day: _day,
  modifiers: _modifiers,
  ...props
}: DayProps) {
  return (
    <div
      {...props}
      className={cn(
        'flex min-h-[52px] min-w-0 items-center justify-center p-0',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function PlanningCalendarDayButton({
  className,
  children,
  day,
  modifiers,
  markers: _markers,
  nutritionDays,
  showNutrition = false,
  compact: _compact = false,
  sessionDots,
  enableDayDrop = false,
  dayDropDisabled,
  ...props
}: DayButtonProps & {
  markers: CalendarMarkers
  nutritionDays?: Map<string, NutritionDayAggregate>
  showNutrition?: boolean
  compact?: boolean
  sessionDots?: Map<string, ProgramCalendarDot[]>
  enableDayDrop?: boolean
  dayDropDisabled?: (date: Date) => boolean
}) {
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const dateKey = format(day.date, 'yyyy-MM-dd')
  const sportKind: DayMarkerKind | null = modifiers.done
    ? 'done'
    : modifiers.planned
      ? 'planned'
      : null
  const daySessionDots = sessionDots?.get(dateKey) ?? []
  const nutrition = nutritionDays?.get(dateKey)
  const isToday = Boolean(modifiers.today)
  const isSelected = Boolean(modifiers.selected) && !isToday
  const highlight = isToday || isSelected
  const nutritionStyle = nutritionDiskClass(
    nutrition,
    showNutrition,
    highlight,
    Boolean(modifiers.outside),
  )
  const showSportMarker = !modifiers.outside && sportKind != null
  const dropDisabled =
    !enableDayDrop ||
    Boolean(modifiers.outside) ||
    (dayDropDisabled?.(day.date) ?? false)
  const { setNodeRef, isOver } = useDroppable({
    id: programDayDropId(dateKey),
    disabled: dropDisabled,
    data: {
      type: 'program-day',
      dateKey,
      date: day.date,
    },
  })

  const setRefs = React.useCallback(
    (node: HTMLButtonElement | null) => {
      buttonRef.current = node
      setNodeRef(node)
    },
    [setNodeRef],
  )

  React.useEffect(() => {
    if (!modifiers.focused || !buttonRef.current) {
      return
    }

    if (buttonRef.current === document.activeElement) {
      return
    }

    buttonRef.current.focus({ preventScroll: true })
  }, [modifiers.focused])

  const ariaLabel = buildPlanningDayAriaLabel({
    date: day.date,
    outside: modifiers.outside,
    today: modifiers.today,
    nutrition,
    showNutrition,
    sportKind,
    sessionDots: daySessionDots,
  })

  const showTonalPlate = isToday || isSelected

  return (
    <button
      ref={setRefs}
      type="button"
      {...props}
      className={cn(
        // Maquette Calendrier : cellule 52 px, rayon 12, fond surface2 si aujourd'hui.
        // Ne pas utiliser rounded-xl (token DS = 20 px) → ovale sur cellule ~45 px.
        'flex min-h-[52px] w-full flex-col items-center justify-center gap-1 bg-transparent px-0 py-0.5 text-foreground transition-[transform,background-color] duration-120 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus',
        showTonalPlate && 'bg-surface2',
        isOver && !dropDisabled && 'bg-sage/20 ring-2 ring-sage/50',
        modifiers.outside && 'hover:bg-transparent',
        className,
        'rounded-[12px]',
      )}
      aria-label={ariaLabel}
      aria-current={isToday ? 'date' : undefined}
    >
      <span
        className={cn(
          NUMBER_SLOT,
          modifiers.outside && 'font-semibold text-text3',
          showTonalPlate && 'font-bold text-brand-accent',
          !showTonalPlate && nutritionStyle,
        )}
      >
        {children}
      </span>
      <span
        className={cn(
          SPORT_SLOT,
          daySessionDots.length > 1 && 'w-auto min-w-2 gap-0.5',
        )}
        aria-hidden
      >
        {daySessionDots.length > 0 && !modifiers.outside ? (
          daySessionDots.map((dot, index) => (
            <span
              key={`${dot.label}-${index}`}
              className={PROGRAM_SESSION_DOT_CLASS[dot.token]}
            />
          ))
        ) : showSportMarker ? (
          <SportDayMarker kind={sportKind} />
        ) : (
          <span className="block h-2" />
        )}
      </span>
    </button>
  )
}

function PlanningWeekday({ className, children, ...props }: WeekdayProps) {
  return (
    <div
      role="columnheader"
      {...props}
      className={cn(
        'px-0 py-1 text-center text-xs font-semibold uppercase text-text2',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function createPlanningCalendarComponents(options: {
  markers: CalendarMarkers
  nutritionDays?: Map<string, NutritionDayAggregate>
  showNutrition?: boolean
  compact?: boolean
  sessionDots?: Map<string, ProgramCalendarDot[]>
  enableDayDrop?: boolean
  dayDropDisabled?: (date: Date) => boolean
}) {
  return {
    Day: PlanningCalendarDay,
    Weekday: PlanningWeekday,
    DayButton: (props: DayButtonProps) => (
      <PlanningCalendarDayButton {...props} {...options} />
    ),
  }
}
