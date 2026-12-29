import { Link } from '@tanstack/react-router'
import { format, parseISO, startOfMonth } from 'date-fns'
import { fr } from 'date-fns/locale'
import {
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Dumbbell,
  History,
  SlidersHorizontal,
  Play,
  Plus,
  UtensilsCrossed,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { DayPeriodSection } from '@/components/cycle/DayPeriodSection'
import { GroupClassOccurrenceRow } from '@/components/group-class/GroupClassOccurrenceRow'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCalendarData } from '@/hooks/useCalendarData'
import { useCreateSimpleWorkout } from '@/hooks/useWorkouts'
import { useNutritionSettings } from '@/hooks/useNutritionSettings'
import { OccurrenceLoadsDialog } from '@/components/schedule/OccurrenceLoadsDialog'
import {
  WorkoutCalendar,
  type WorkoutCalendarProps,
} from '@/components/schedule/WorkoutCalendar'
import { Pill } from '@/design-system'
import { MEAL_ICONS, MEAL_ICON_TINT } from '@/lib/nutrition/meal-visuals'
import { toDateKey } from '@/lib/nutrition/dates'
import { isNutritionConfigured } from '@/lib/nutrition/onboarding'
import type { NutritionDayAggregate } from '@/lib/nutrition/streak'
import { MEAL_LABELS, MEAL_TYPES } from '@/lib/nutrition/types'
import {
  allWorkoutsFromMarkers,
  canStartPlannedOccurrence,
  formatDayMarkerTitle,
  getDayMarker,
  isPastCalendarDay,
  type CalendarMarkers,
} from '@/lib/schedule/calendar-markers'
import {
  findFulfillingWorkout,
  workoutOccurrenceKey,
} from '@/lib/schedule/occurrence-fulfillment'
import type { CalendarWorkoutSummary } from '@/lib/graphql/operations'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'
import { cn } from '@/lib/utils'
import { summarizePrescribedSets } from '@/lib/workout/prescription-deviation'
import { describeActionError } from '@/lib/ui/query-error'

type CalendarDayDetailProps = {
  markers: CalendarMarkers
  date: Date
  nutritionDay?: NutritionDayAggregate
  dailyTarget?: number
  showNutrition?: boolean
  embedded?: boolean
  onStartPlanned?: (occurrence: ScheduleOccurrence) => void
  onPlanDate?: (date: Date) => void
  isStarting?: boolean
  /** Faux sous le filtre « Cours » : on n'y ajoute pas d'activité libre. */
  allowPastActivity?: boolean
}

function SimplePastActivityForm({ date }: { date: Date }) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const createSimple = useCreateSimpleWorkout()

  useEffect(() => {
    setName('')
    setError(null)
  }, [date])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    if (!name.trim()) {
      setError('Le nom est obligatoire.')
      return
    }

    setError(null)

    try {
      await createSimple.mutateAsync({ title: name.trim(), date })
      setName('')
    } catch (submitError) {
      setError(
        describeActionError(submitError, "Impossible d'ajouter l'activité."),
      )
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nom de l'activité"
          disabled={createSimple.isPending}
          aria-label="Nom de l'activité"
        />
        <Button
          type="submit"
          variant="soft"
          size="sm"
          className="shrink-0"
          disabled={createSimple.isPending}
        >
          <Plus className="size-3.5" />
          Ajouter
        </Button>
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </form>
  )
}

export function PlanningDayConnector({ date }: { date: Date }) {
  return (
    <div
      className="relative border-t border-line bg-surface2 px-4 py-2.5"
      aria-hidden
    >
      <div className="pointer-events-none absolute left-1/2 top-0 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        <span className="size-2.5 rotate-45 bg-surface2" />
      </div>
      <div className="flex items-center justify-center gap-2">
        <CalendarDays className="size-3.5 shrink-0 text-brand-accent" />
        <p className="text-sm font-bold capitalize text-foreground">
          {format(date, 'EEEE d MMMM', { locale: fr })}
        </p>
      </div>
    </div>
  )
}

export function CalendarDayDetail({
  markers,
  date,
  nutritionDay,
  dailyTarget,
  showNutrition = false,
  embedded = false,
  onStartPlanned,
  onPlanDate,
  isStarting = false,
  allowPastActivity = true,
}: CalendarDayDetailProps) {
  const marker = getDayMarker(markers, date)
  const [loadsOccurrence, setLoadsOccurrence] = useState<ScheduleOccurrence | null>(null)
  const fulfillmentWorkouts = useMemo(
    () => allWorkoutsFromMarkers(markers),
    [markers],
  )
  const plannedFulfillment = useMemo(() => {
    const consumedWorkoutKeys = new Set<string>()
    const byKey = new Map<
      string,
      { isFulfilled: boolean; fulfillingWorkout?: CalendarWorkoutSummary }
    >()

    for (const occurrence of marker?.planned ?? []) {
      const key = `${occurrence.sessionId}-${occurrence.date}`
      const fulfillingWorkout = findFulfillingWorkout(
        fulfillmentWorkouts,
        occurrence,
        undefined,
        consumedWorkoutKeys,
      )
      const isFulfilled = fulfillingWorkout !== undefined
      if (fulfillingWorkout) {
        consumedWorkoutKeys.add(workoutOccurrenceKey(fulfillingWorkout))
      }
      byKey.set(key, { isFulfilled, fulfillingWorkout })
    }

    return byKey
  }, [marker?.planned, fulfillmentWorkouts])
  const isPastDay = isPastCalendarDay(date)
  const hasSportContent = Boolean(marker?.workouts.length || marker?.planned.length)
  const hasNutritionContent = Boolean(showNutrition && nutritionDay?.hasLogs)
  const hasContent = hasSportContent || hasNutritionContent
  const dateKey = toDateKey(date)

  return (
    <div
      className={cn(
        'animate-in fade-in slide-in-from-top-2 space-y-4 duration-300',
        embedded
          ? 'px-5 pb-5 pt-4'
          : 'rounded-[20px] bg-surface p-5',
      )}
    >
      {!embedded ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-base font-bold capitalize leading-tight text-foreground">
              {formatDayMarkerTitle(marker, date)}
            </p>
            <p className="text-xs text-text2">
              {hasContent
                ? 'Détail de la journée sélectionnée'
                : isPastDay
                  ? 'Aucune activité enregistrée pour ce jour'
                  : 'Rien de prévu pour ce jour'}
            </p>
          </div>
          <Pill tone="default" className="shrink-0 py-1">
            <CalendarDays className="size-3" />
            Jour
          </Pill>
        </div>
      ) : (
        <p className="text-xs text-text2">
          {hasContent
            ? 'Détail de la journée sélectionnée'
            : isPastDay
              ? 'Aucune activité enregistrée pour ce jour'
              : 'Rien de prévu pour ce jour'}
        </p>
      )}

      {embedded ? <DayPeriodSection dateKey={dateKey} /> : null}

      {marker?.workouts.length ? (
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text2">
            Réalisé
          </p>
          <ul className="space-y-2">
            {marker.workouts.map((workout) => (
              <li key={workout.id}>
                <Link
                  to="/app/workouts/$workoutId"
                  params={{ workoutId: workout.id }}
                  className="flex items-center justify-between gap-3 rounded-[12px] bg-surface2 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold">{workout.title}</p>
                    <p className="text-xs text-text2">
                      {format(parseISO(workout.started_at), 'HH:mm', { locale: fr })}
                    </p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-text2" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {marker?.planned.length ? (
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text2">
            {isPastDay ? 'Manqué' : 'Planifié'}
          </p>
          <ul className="space-y-2">
            {marker.planned.map((occurrence) => {
              if (occurrence.groupClass) {
                return (
                  <li key={`${occurrence.sessionId}-${occurrence.date}`}>
                    <GroupClassOccurrenceRow occurrence={occurrence} />
                  </li>
                )
              }
              const fulfillmentKey = `${occurrence.sessionId}-${occurrence.date}`
              const { isFulfilled, fulfillingWorkout } =
                plannedFulfillment.get(fulfillmentKey) ?? {
                  isFulfilled: false,
                  fulfillingWorkout: undefined,
                }
              const canStartThis = canStartPlannedOccurrence(
                date,
                {
                  workouts: fulfillmentWorkouts,
                  planned: marker?.planned ?? [],
                },
                occurrence,
              )
              const isMissed = isPastDay && !isFulfilled
              // Planning perso avec modèle : charges ajustables tant que la séance est à venir.
              const canPlanLoads =
                !isPastDay && !isFulfilled && !occurrence.coachProgram && Boolean(occurrence.workoutTemplateId)

              const occurrenceContent = (
                <>
                  <div className="min-w-0">
                    <p className={cn('truncate font-bold', isMissed && 'text-text2')}>
                      {occurrence.title}
                      {isMissed ? <span className="sr-only"> (non réalisée)</span> : null}
                    </p>
                    {occurrence.workoutTemplateName ? (
                      <p className="text-xs text-text2">
                        {occurrence.workoutTemplateName}
                      </p>
                    ) : null}
                  </div>
                  {canStartThis && onStartPlanned ? (
                    <Button
                      type="button"
                      variant="soft"
                      size="sm"
                      className="shrink-0 bg-surface text-brand-accent"
                      disabled={isStarting}
                      onClick={() => onStartPlanned(occurrence)}
                    >
                      <Play className="size-3" />
                      Go
                    </Button>
                  ) : fulfillingWorkout ? (
                    <ChevronRight className="size-4 shrink-0 text-text2" />
                  ) : (
                    <CalendarClock
                      className={cn(
                        'size-4 shrink-0',
                        isMissed ? 'text-text3' : 'text-brand-accent',
                      )}
                    />
                  )}
                </>
              )

              const rowClassName = cn(
                'flex items-center justify-between gap-3 rounded-[12px] bg-surface2 px-3 py-2.5',
              )

              return (
                <li key={`${occurrence.sessionId}-${occurrence.date}`}>
                  {fulfillingWorkout ? (
                    <Link
                      to="/app/workouts/$workoutId"
                      params={{ workoutId: fulfillingWorkout.id }}
                      className={rowClassName}
                    >
                      {occurrenceContent}
                    </Link>
                  ) : (
                    <div className={rowClassName}>{occurrenceContent}</div>
                  )}
                  {occurrence.plannedLoads ? (
                    <ul className="mt-1 space-y-0.5 px-3 text-[13px] text-text2" data-testid="planned-loads-summary">
                      {occurrence.plannedLoads.exercises.map((line, index) => (
                        <li key={index}>
                          <span className="font-semibold text-foreground">{line.exerciseName ?? 'Exercice'}</span>
                          {' : '}
                          {summarizePrescribedSets(line.sets)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {canPlanLoads ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mt-1 min-h-11 w-full"
                      onClick={() => setLoadsOccurrence(occurrence)}
                    >
                      <SlidersHorizontal className="size-4" />
                      {occurrence.plannedLoads ? 'Modifier les charges prévues' : 'Prévoir les charges'}
                    </Button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {showNutrition ? (
        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-text2">
            Nutrition
          </p>
          {hasNutritionContent && dailyTarget ? (
            <div className="space-y-2 rounded-[12px] bg-surface2 px-3 py-2.5">
              <p className="font-bold text-foreground">
                {Math.round(nutritionDay!.calories)} / {dailyTarget} kcal
              </p>
              <p className="text-xs text-text2">
                {nutritionDay!.status === 'on_target'
                  ? 'Objectif calorique respecté'
                  : 'Objectif calorique dépassé'}
              </p>
              {nutritionDay!.loggedMeals && nutritionDay!.loggedMeals.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {MEAL_TYPES.filter((mealType) =>
                    nutritionDay!.loggedMeals?.includes(mealType),
                  ).map((mealType) => {
                    const Icon = MEAL_ICONS[mealType]
                    return (
                      <Pill
                        key={mealType}
                        tone="default"
                        className={cn('gap-1 py-1', MEAL_ICON_TINT[mealType])}
                      >
                        <Icon className="size-3" />
                        {MEAL_LABELS[mealType]}
                      </Pill>
                    )
                  })}
                </div>
              ) : null}
              <Button
                asChild
                variant="soft"
                size="sm"
                className="w-full"
              >
                <Link to="/app/diet" search={{ date: dateKey }}>
                  <UtensilsCrossed className="size-4" />
                  Voir le journal alimentaire
                </Link>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-[12px] bg-surface2 px-4 py-4 text-center">
              <UtensilsCrossed className="size-7 text-text2 opacity-60" />
              <p className="text-sm text-text2">
                Aucun aliment enregistré ce jour-là.
              </p>
              <Button asChild variant="soft" size="sm" >
                <Link to="/app/diet" search={{ date: dateKey }}>
                  Ouvrir la diète
                </Link>
              </Button>
            </div>
          )}
        </section>
      ) : null}

      {!hasContent ? (
        <div className="flex flex-col items-center gap-2 rounded-[12px] bg-surface2 px-4 py-6 text-center">
          <Dumbbell className="size-8 text-text2 opacity-60" />
          <p className="text-sm text-text2">
            {isPastDay ? 'Aucune séance enregistrée.' : 'Rien de prévu pour ce jour.'}
          </p>
        </div>
      ) : null}

      {isPastDay ? (
        !allowPastActivity ? null : <div className="space-y-2 rounded-[12px] bg-surface2 p-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-text2">
            <History className="size-3.5" />
            Ajouter une activité passée
          </p>
          <SimplePastActivityForm date={date} />
        </div>
      ) : onPlanDate ? (
        <Button
          type="button"
          variant="soft"
          size="sm"
          className="w-full"
          onClick={() => onPlanDate(date)}
        >
          <CalendarClock className="size-4" />
          Planifier une séance
        </Button>
      ) : null}

      {loadsOccurrence ? (
        <OccurrenceLoadsDialog occurrence={loadsOccurrence} onClose={() => setLoadsOccurrence(null)} />
      ) : null}
    </div>
  )
}

type WorkoutCalendarPanelProps = Omit<WorkoutCalendarProps, 'markers' | 'streak' | 'month' | 'onMonthChange'> & {
  onStartPlanned?: (occurrence: ScheduleOccurrence) => void
  onPlanDate?: (date: Date) => void
  isStarting?: boolean
  hideCalendarStreak?: boolean
  belowCalendar?: React.ReactNode
  initialSelectedDate?: Date
  onlyGroupClasses?: boolean
}

export function WorkoutCalendarPanel({
  onStartPlanned,
  onPlanDate,
  isStarting,
  hideCalendarStreak = false,
  belowCalendar,
  initialSelectedDate,
  onlyGroupClasses = false,
  mode = 'compact',
  className,
  ...calendarProps
}: WorkoutCalendarPanelProps) {
  const [selected, setSelected] = useState<Date | undefined>(initialSelectedDate)
  const [visibleMonth, setVisibleMonth] = useState(
    () => startOfMonth(selected ?? new Date()),
  )
  const { data: nutritionSettings } = useNutritionSettings()
  const nutritionConfigured = isNutritionConfigured(nutritionSettings)
  const dailyTarget = nutritionSettings?.daily_calorie_target
  const { markers, nutritionDays, weeklyStreak, isLoading, error } = useCalendarData({
    visibleMonth,
    nutritionDailyTarget: nutritionConfigured ? dailyTarget : null,
    onlyGroupClasses,
  })

  if (isLoading) {
    return <p className="text-sm text-text2">Chargement du calendrier…</p>
  }

  if (error) {
    return (
      <p className="text-sm text-destructive">
        {describeActionError(error, 'Erreur de chargement')}
      </p>
    )
  }

  const selectedNutritionDay = selected
    ? nutritionDays.get(toDateKey(selected))
    : undefined

  return (
    <div className={cn('w-full space-y-4', className)}>
      <WorkoutCalendar
        {...calendarProps}
        markers={markers}
        nutritionDays={nutritionDays}
        showNutrition={nutritionConfigured && !onlyGroupClasses}
        mode={mode}
        streak={hideCalendarStreak ? undefined : weeklyStreak}
        month={visibleMonth}
        onMonthChange={setVisibleMonth}
        selected={selected}
        // Planning : un jour est ouvert dès l'arrivée, le toucher de nouveau ne le referme pas.
        onSelect={(date) => setSelected(date ?? (mode === 'full' ? selected : undefined))}
      />
      {selected && mode === 'full' ? (
        <>
          <PlanningDayConnector date={selected} />
          <CalendarDayDetail
            markers={markers}
            date={selected}
            nutritionDay={selectedNutritionDay}
            dailyTarget={dailyTarget}
            showNutrition={nutritionConfigured && !onlyGroupClasses}
            allowPastActivity={!onlyGroupClasses}
            embedded
            onStartPlanned={onStartPlanned}
            onPlanDate={onPlanDate}
            isStarting={isStarting}
          />
        </>
      ) : selected ? (
        <CalendarDayDetail
          markers={markers}
          date={selected}
          nutritionDay={selectedNutritionDay}
          dailyTarget={dailyTarget}
          showNutrition={nutritionConfigured}
          onStartPlanned={onStartPlanned}
          onPlanDate={onPlanDate}
          isStarting={isStarting}
        />
      ) : null}
      {belowCalendar ? <div>{belowCalendar}</div> : null}
    </div>
  )
}
