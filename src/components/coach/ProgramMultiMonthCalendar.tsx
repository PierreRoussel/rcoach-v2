import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useCallback, useMemo } from 'react'

import { WorkoutCalendar } from '@/components/schedule/WorkoutCalendar'
import {
  isDateInProgramRange,
  programMonthStarts,
  type ProgramCalendarDot,
} from '@/lib/coach/program-builder'
import type { CalendarMarkers } from '@/lib/schedule/calendar-markers'

type ProgramMultiMonthCalendarProps = {
  startDate: string
  durationWeeks: number
  markers: CalendarMarkers
  sessionDots: Map<string, ProgramCalendarDot[]>
  selected: Date
  onSelect: (date: Date) => void
}

export function ProgramMultiMonthCalendar({
  startDate,
  durationWeeks,
  markers,
  sessionDots,
  selected,
  onSelect,
}: ProgramMultiMonthCalendarProps) {
  const months = useMemo(
    () => programMonthStarts(startDate, durationWeeks),
    [startDate, durationWeeks],
  )

  const dayDropDisabled = useCallback(
    (date: Date) => !isDateInProgramRange(startDate, durationWeeks, date),
    [startDate, durationWeeks],
  )

  return (
    <section
      className="space-y-3 rounded-[20px] bg-surface p-4"
      aria-label="Programmation multi-mois"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
          Programmation
        </p>
        <h2 className="mt-1 text-base font-bold text-text">
          {months.length > 1
            ? `${months.length} mois sur la même vue`
            : 'Vue du mois'}
        </h2>
        <p className="mt-1 text-[13px] text-text2">
          Glissez un modèle sur un jour, ou sélectionnez un jour puis utilisez +.
        </p>
      </div>

      <div className="max-h-[min(70vh,720px)] space-y-4 overflow-y-auto pr-1">
        {months.map((month) => {
          const monthKey = format(month, 'yyyy-MM')
          return (
            <div key={monthKey} className="rounded-[16px] bg-surface2 p-3">
              <p className="mb-2 text-center text-sm font-bold capitalize text-text">
                {format(month, 'MMMM yyyy', { locale: fr })}
              </p>
              <WorkoutCalendar
                markers={markers}
                sessionDots={sessionDots}
                mode="compact"
                embedded
                showLegend={false}
                showNutrition={false}
                hideMonthNav
                enableDayDrop
                dayDropDisabled={dayDropDisabled}
                selected={selected}
                onSelect={(date) => {
                  if (date) {
                    onSelect(date)
                  }
                }}
                month={month}
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}
