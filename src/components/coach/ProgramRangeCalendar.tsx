import { useDroppable } from '@dnd-kit/core'
import {
  addDays,
  addMonths,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { fr } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  PROGRAM_SESSION_DOT_CLASS,
  clampProgramMonth,
  datesInDayRange,
  isDateInDayRange,
  isDateInProgramRange,
  normalizeDayRange,
  programDayDropId,
  programMonthStarts,
  type ProgramCalendarDot,
  type ProgramDayRange,
} from '@/lib/coach/program-builder'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const

type ProgramRangeCalendarProps = {
  startDate: string
  durationWeeks: number
  sessionDots: Map<string, ProgramCalendarDot[]>
  range: ProgramDayRange
  onRangeChange: (range: ProgramDayRange) => void
  /** Mobile: one month at a time with previous / next (rule 31). */
  singleMonth?: boolean
}

function dayKey(date: Date) {
  return format(date, 'yyyy-MM-dd')
}

function dateFromKey(key: string): Date {
  return new Date(`${key}T12:00:00`)
}

/**
 * Calendrier compact multi-mois du constructeur de programme.
 * Clic = un jour, Maj+clic ou glisser = une plage de jours ; chaque jour reste
 * une cible de dépôt pour les modèles de la bibliothèque.
 */
export function ProgramRangeCalendar({
  startDate,
  durationWeeks,
  sessionDots,
  range,
  onRangeChange,
  singleMonth = false,
}: ProgramRangeCalendarProps) {
  const months = useMemo(
    () => programMonthStarts(startDate, durationWeeks),
    [startDate, durationWeeks],
  )
  const [visibleMonth, setVisibleMonth] = useState(() =>
    clampProgramMonth(months, range.start),
  )
  const shownMonth = clampProgramMonth(months, visibleMonth)
  const shownIndex = months.findIndex((month) => isSameMonth(month, shownMonth))

  const anchorRef = useRef<Date>(range.start)
  const draggingRef = useRef(false)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    function stop() {
      draggingRef.current = false
      setDragging(false)
    }
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
  }, [])

  const selectDay = useCallback(
    (date: Date, extend: boolean) => {
      if (extend) {
        onRangeChange(normalizeDayRange(anchorRef.current, date))
        return
      }
      anchorRef.current = date
      onRangeChange(normalizeDayRange(date, date))
    },
    [onRangeChange],
  )

  function handlePointerDown(event: React.PointerEvent<HTMLElement>, date: Date) {
    if (event.pointerType !== 'mouse' || event.button !== 0) {
      return
    }
    event.preventDefault()
    selectDay(date, event.shiftKey)
    draggingRef.current = true
    setDragging(true)
  }

  function handlePointerMove(event: React.PointerEvent<HTMLElement>) {
    if (!draggingRef.current) {
      return
    }
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-program-day]')
    const key = target?.dataset.programDay
    if (key) {
      const next = normalizeDayRange(anchorRef.current, dateFromKey(key))
      if (!isSameDay(next.start, range.start) || !isSameDay(next.end, range.end)) {
        onRangeChange(next)
      }
    }
  }

  const rangeDays = datesInDayRange(range).length
  const shownMonths = singleMonth ? [shownMonth] : months

  return (
    <section
      className="space-y-3 rounded-[20px] bg-surface p-4"
      aria-label="Programmation multi-mois"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
            Programmation
          </p>
          <h2 className="mt-1 text-base font-bold text-text">
            {singleMonth && months.length > 1
              ? `Mois ${shownIndex + 1} sur ${months.length}`
              : months.length > 1
                ? `${months.length} mois sur la même vue`
                : 'Vue du mois'}
          </h2>
          <p className="mt-1 text-[13px] text-text2">
            {singleMonth
              ? 'Touchez un jour, puis ajoutez une séance.'
              : 'Cliquez un jour, Maj+clic ou glissez pour une plage, puis déposez un modèle.'}
          </p>
        </div>
        {singleMonth && months.length > 1 ? (
          <div className="flex gap-1">
            <Button
              type="button"
              variant="soft"
              size="icon"
              aria-label="Mois précédent"
              disabled={shownIndex <= 0}
              onClick={() => setVisibleMonth(addMonths(shownMonth, -1))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              variant="soft"
              size="icon"
              aria-label="Mois suivant"
              disabled={shownIndex >= months.length - 1}
              onClick={() => setVisibleMonth(addMonths(shownMonth, 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        ) : null}
      </div>

      {rangeDays > 1 ? (
        <p className="text-[13px] font-semibold text-text" data-testid="program-range-summary">
          {rangeDays} jours sélectionnés · du {format(range.start, 'd MMM', { locale: fr })} au{' '}
          {format(range.end, 'd MMM', { locale: fr })}
        </p>
      ) : null}

      <div
        className={cn(
          'grid gap-3',
          !singleMonth && 'sm:grid-cols-2 2xl:grid-cols-3',
          dragging && 'cursor-cell select-none',
        )}
        onPointerMove={handlePointerMove}
      >
        {shownMonths.map((month) => (
          <ProgramMonthGrid
            key={format(month, 'yyyy-MM')}
            month={month}
            startDate={startDate}
            durationWeeks={durationWeeks}
            sessionDots={sessionDots}
            range={range}
            onPointerDownDay={handlePointerDown}
            onClickDay={(event, date) => {
              // Souris : déjà géré au pointerdown. Tactile / clavier : sélection simple.
              if (event.detail > 0 && (event.nativeEvent as PointerEvent).pointerType === 'mouse') {
                return
              }
              selectDay(date, event.shiftKey)
            }}
          />
        ))}
      </div>
    </section>
  )
}

function ProgramMonthGrid({
  month,
  startDate,
  durationWeeks,
  sessionDots,
  range,
  onPointerDownDay,
  onClickDay,
}: {
  month: Date
  startDate: string
  durationWeeks: number
  sessionDots: Map<string, ProgramCalendarDot[]>
  range: ProgramDayRange
  onPointerDownDay: (event: React.PointerEvent<HTMLElement>, date: Date) => void
  onClickDay: (event: React.MouseEvent<HTMLButtonElement>, date: Date) => void
}) {
  const days = useMemo(() => {
    const first = startOfWeek(startOfMonth(month), { weekStartsOn: 1 })
    first.setHours(12, 0, 0, 0)
    return Array.from({ length: 42 }, (_, index) => addDays(first, index))
  }, [month])

  return (
    <div className="rounded-[16px] bg-surface2 p-2.5">
      <p className="mb-1.5 text-center text-[13px] font-bold capitalize text-text">
        {format(month, 'MMMM yyyy', { locale: fr })}
      </p>
      <div className="grid grid-cols-7 gap-0.5" role="grid">
        {WEEKDAYS.map((label, index) => (
          <span
            key={index}
            className="pb-1 text-center text-[11px] font-semibold text-text3"
            aria-hidden
          >
            {label}
          </span>
        ))}
        {days.map((date) =>
          isSameMonth(date, month) ? (
            <ProgramDayCell
              key={dayKey(date)}
              date={date}
              inProgram={isDateInProgramRange(startDate, durationWeeks, date)}
              dots={sessionDots.get(dayKey(date)) ?? []}
              range={range}
              onPointerDown={onPointerDownDay}
              onClick={onClickDay}
            />
          ) : (
            <span key={dayKey(date)} aria-hidden />
          ),
        )}
      </div>
    </div>
  )
}

function ProgramDayCell({
  date,
  inProgram,
  dots,
  range,
  onPointerDown,
  onClick,
}: {
  date: Date
  inProgram: boolean
  dots: ProgramCalendarDot[]
  range: ProgramDayRange
  onPointerDown: (event: React.PointerEvent<HTMLElement>, date: Date) => void
  onClick: (event: React.MouseEvent<HTMLButtonElement>, date: Date) => void
}) {
  const key = dayKey(date)
  const { setNodeRef, isOver } = useDroppable({
    id: programDayDropId(key),
    disabled: !inProgram,
    data: { type: 'program-day', dateKey: key, date },
  })
  const selected = isDateInDayRange(range, date)
  const isEdge = isSameDay(range.start, date) || isSameDay(range.end, date)
  const isToday = isSameDay(new Date(), date)

  return (
    <button
      ref={setNodeRef}
      type="button"
      data-program-day={key}
      aria-pressed={selected}
      aria-label={`${format(date, 'EEEE d MMMM', { locale: fr })}${
        dots.length ? ` · ${dots.map((dot) => dot.label).join(', ')}` : ''
      }`}
      onPointerDown={(event) => onPointerDown(event, date)}
      onClick={(event) => onClick(event, date)}
      className={cn(
        'flex h-10 flex-col items-center justify-center gap-0.5 rounded-[10px] text-[13px] font-semibold tabular-nums text-text transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus',
        !inProgram && 'text-text3',
        inProgram && !selected && 'hover:bg-surface',
        selected && 'bg-cta/20',
        isEdge && 'bg-cta text-cta-fg',
        isOver && inProgram && 'bg-sage/25 ring-2 ring-sage/60',
      )}
    >
      <span className={cn(isToday && !isEdge && 'text-brand-accent underline underline-offset-2')}>
        {date.getDate()}
      </span>
      <span className="flex h-1.5 items-center gap-0.5">
        {dots.map((dot, index) => (
          <span
            key={index}
            className={cn(PROGRAM_SESSION_DOT_CLASS[dot.token], 'size-1.5')}
          />
        ))}
      </span>
    </button>
  )
}
