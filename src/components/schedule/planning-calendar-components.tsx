import type { DayButtonProps } from 'react-day-picker'

import {
  PlanningCalendarDay,
  PlanningCalendarDayButton,
  PlanningWeekday,
} from '@/components/schedule/PlanningCalendarDay'
import type { ProgramCalendarDot } from '@/lib/coach/program-builder'
import type { NutritionDayAggregate } from '@/lib/nutrition/streak'
import type { CalendarMarkers } from '@/lib/schedule/calendar-markers'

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
