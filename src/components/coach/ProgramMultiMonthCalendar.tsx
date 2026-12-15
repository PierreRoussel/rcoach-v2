import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { useCallback, useMemo, useState } from 'react'

import { WorkoutCalendar } from '@/components/schedule/WorkoutCalendar'
import {
  clampProgramMonth,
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
  /** Mobile: one month at a time with previous / next (rule 31). */
  singleMonth?: boolean
}

export function ProgramMultiMonthCalendar({
  startDate,
  durationWeeks,
  markers,
  sessionDots,
  selected,
  onSelect,
  singleMonth = false,
}: ProgramMultiMonthCalendarProps) {
  const months = useMemo(
    () => programMonthStarts(startDate, durationWeeks),
    [startDate, durationWeeks],
  )

  const dayDropDisabled = useCallback(
    (date: Date) => !isDateInProgramRange(startDate, durationWeeks, date),
    [startDate, durationWeeks],
  )

  const [visibleMonth, setVisibleMonth] = useState(() =>
    clampProgramMonth(months, selected),
  )
  const shownMonth = clampProgramMonth(months, visibleMonth)
  const shownIndex = months.findIndex(
    (month) => format(month, 'yyyy-MM') === format(shownMonth, 'yyyy-MM'),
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
          {singleMonth
            ? months.length > 1
              ? `Mois ${shownIndex + 1} sur ${months.length}`
              : 'Vue du mois'
            : months.length > 1
              ? `${months.length} mois sur la même vue`
              : 'Vue du mois'}
        </h2>
        <p className="mt-1 text-[13px] text-text2">
          {singleMonth
            ? 'Sélectionnez un jour, puis ajoutez une séance.'
            : 'Glissez un modèle sur un jour, ou sélectionnez un jour puis utilisez +.'}
        </p>
      </div>

      {singleMonth ? (
        <WorkoutCalendar
          markers={markers}
          sessionDots={sessionDots}
          mode="compact"
          embedded
          showLegend={false}
          showNutrition={false}
          enableDayDrop
          dayDropDisabled={dayDropDisabled}
          selected={selected}
          onSelect={(date) => {
            if (date) {
              onSelect(date)
            }
          }}
          month={shownMonth}
          onMonthChange={(month) =>
            setVisibleMonth(clampProgramMonth(months, month))
          }
        />
      ) : (
        <div className="max-h-[min(70svh,720px)] space-y-4 overflow-y-auto pr-1">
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
      )}
    </section>
  )
}
