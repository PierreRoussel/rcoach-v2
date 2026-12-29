import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Play } from 'lucide-react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { AdjustSessionSheet } from '@/components/cycle/AdjustSessionSheet'
import { FeelingCheck } from '@/components/cycle/FeelingCheck'
import { Button } from '@/components/ui/button'
import { useActivitiesAvailable } from '@/hooks/useActivities'
import { useActivityStore } from '@/lib/activity/activity-store'
import { noteSessionStarted, useTodayFeeling } from '@/lib/cycle/feeling'
import { useActiveWorkoutElapsed } from '@/hooks/useActiveWorkoutElapsed'
import { useExerciseLocale } from '@/hooks/useExerciseLocale'
import { useStartPlannedSession } from '@/hooks/useStartPlannedSession'
import { useYesterdayMissedCatchUp } from '@/hooks/useYesterdayMissedCatchUp'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'
import { formatRelativeScheduleDate } from '@/lib/schedule/format-relative-schedule-date'
import { cn } from '@/lib/utils'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'
import type { SessionLevel } from '@/lib/workout/session-level'
import {
  buildCircuitSteps,
  computeWorkoutProgressPercent,
  countCompletedSets,
  countPlannedSets,
  findNextStepIndexAfter,
  getExerciseInstanceDisplayName,
} from '@/lib/workout/workout-circuit'

// Chargé seulement pendant une séance : tient l'entrée de l'app sous son budget.
const ActivityHomeHero = lazy(() =>
  import('@/components/activity/ActivityResume').then((module) => ({ default: module.ActivityHomeHero })),
)

type HomeSessionHeroProps = {
  todaySession: ScheduleOccurrence | null
  nextSession: ScheduleOccurrence | null
}

function catchUpSubtitle(missedCount: number): string {
  if (missedCount > 1) {
    return `Prévue hier — tu peux encore la rattraper aujourd'hui (+${missedCount - 1} autre${missedCount > 2 ? 's' : ''})`
  }
  return "Prévue hier — tu peux encore la rattraper aujourd'hui"
}

export function HomeSessionHero({
  todaySession,
  nextSession,
}: HomeSessionHeroProps) {
  const navigate = useNavigate()
  const startedAt = useActiveWorkoutStore((state) => state.startedAt)
  const title = useActiveWorkoutStore((state) => state.title)
  const exercises = useActiveWorkoutStore((state) => state.exercises)
  const lastCompletedStep = useActiveWorkoutStore((state) => state.lastCompletedStep)
  const startWorkout = useActiveWorkoutStore((state) => state.startWorkout)
  const elapsed = useActiveWorkoutElapsed(startedAt)
  const { startPlannedSession, preparePlannedSession, isStarting } = useStartPlannedSession()
  const locale = useExerciseLocale()
  const {
    scheduleAvailable,
    isLoading: catchUpLoading,
    missedOccurrences,
    primaryOccurrence: missedSession,
  } = useYesterdayMissedCatchUp()
  const [catchUpConfirmOpen, setCatchUpConfirmOpen] = useState(false)

  const hasActivity = useActivityStore((state) => state.draft !== null)
  const activitiesAvailable = useActivitiesAvailable()
  const [adjustOpen, setAdjustOpen] = useState(false)
  const feeling = useTodayFeeling()
  const canAdjust = Boolean(todaySession?.workoutTemplateId || todaySession?.coachProgram)
  // Séance chargée à l'ouverture de la feuille : l'aperçu montre exactement ce qui démarrera.
  const prepared = useQuery({
    queryKey: ['prepared-session', todaySession?.sessionId, todaySession?.date],
    enabled: adjustOpen && canAdjust,
    networkMode: 'always',
    retry: false,
    gcTime: 0,
    queryFn: () => preparePlannedSession(todaySession!),
  })
  const firstLine = prepared.isFetching ? undefined : prepared.data?.lines[0]

  async function startAt(occurrence: ScheduleOccurrence, level: SessionLevel) {
    void noteSessionStarted()
    await startPlannedSession(occurrence, { level, prepared: level === 'planned' ? null : prepared.data })
  }

  if (startedAt) {
    const completed = countCompletedSets(exercises)
    const total = countPlannedSets(exercises)
    const progress = computeWorkoutProgressPercent(exercises)
    const steps = buildCircuitSteps(exercises)
    const nextIndex = findNextStepIndexAfter(steps, exercises, lastCompletedStep)
    const nextStep = nextIndex != null ? steps[nextIndex] : null
    const nextExercise =
      nextStep != null ? exercises[nextStep.exerciseIndex] : null
    const nextName =
      nextStep != null && nextExercise
        ? getExerciseInstanceDisplayName(exercises, nextStep.exerciseIndex, locale)
        : null

    return (
      <section
        className={cn(
          'flex flex-col gap-4 rounded-[20px] bg-surface p-5',
          'border-[1.5px] border-brand-accent',
        )}
      >
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-brand-accent">
            <span className="size-2 rounded-full bg-brand-accent" aria-hidden />
            SÉANCE EN COURS
          </div>
          <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
            {title.trim() || 'Séance'}
          </h1>
        </div>

        <div className="flex items-end justify-between">
          <div>
            <div className="text-[40px] font-bold leading-none tracking-[-0.02em]">
              {elapsed ?? '0:00'}
            </div>
            <div className="mt-1 text-[13px] text-text2">Durée</div>
          </div>
          <div className="text-right">
            <div className="text-[28px] font-bold leading-none">
              {completed}
              <span className="text-base text-text2">/{total}</span>
            </div>
            <div className="mt-1 text-[13px] text-text2">séries validées</div>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="Progression de la séance"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          aria-valuetext={`${completed} série${completed > 1 ? 's' : ''} validée${completed > 1 ? 's' : ''} sur ${total}`}
          className="h-2 overflow-hidden rounded bg-surface2"
        >
          {progress > 0 ? (
            <div
              className="h-2 rounded bg-accent-ui"
              style={{ width: `${progress}%` }}
            />
          ) : null}
        </div>

        {nextName ? (
          <p className="m-0 text-sm text-text2">
            Ensuite :{' '}
            <span className="font-semibold text-foreground">{nextName}</span>
          </p>
        ) : null}

        <Button variant="pill" asChild>
          <Link to="/app/workout/active">
            <Play className="size-[18px] fill-current" aria-hidden />
            Reprendre la séance
          </Link>
        </Button>
      </section>
    )
  }

  if (hasActivity) {
    return (
      <Suspense fallback={<div className="min-h-[220px] rounded-[20px] border-[1.5px] border-border bg-surface" />}>
        <ActivityHomeHero />
      </Suspense>
    )
  }

  if (todaySession) {
    return (
      <>
      <section className="flex flex-col gap-4 rounded-[20px] bg-surface p-5">
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold tracking-[0.12em] text-brand-accent">
            SÉANCE DU JOUR
          </div>
          <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
            {todaySession.workoutTemplateName || todaySession.title}
          </h1>
          <div className="text-sm text-text2">
            {[
              todaySession.timeLocal
                ? todaySession.timeLocal.slice(0, 5).replace(':', 'h')
                : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Séance planifiée'}
          </div>
        </div>
        {canAdjust ? <FeelingCheck onAdjust={() => setAdjustOpen(true)} /> : null}
        <Button
          variant="pill"
          disabled={isStarting}
          onClick={() => void startAt(todaySession, 'planned')}
        >
          <Play className="size-[18px] fill-current" aria-hidden />
          {isStarting ? 'Démarrage…' : 'Démarrer la séance'}
        </Button>
      </section>
      <AdjustSessionSheet
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        preview={firstLine ? { line: firstLine, emom: prepared.data?.options.sessionMode === 'emom' } : null}
        loadFailed={prepared.isError}
        onRetry={() => void prepared.refetch()}
        coachSession={Boolean(todaySession.coachProgram)}
        initial={feeling === 'low' ? 'light' : 'planned'}
        proposed={feeling === 'low' ? 'light' : undefined}
        isPending={isStarting}
        onConfirm={(level) => void startAt(todaySession, level)}
      />
      </>
    )
  }

  if (scheduleAvailable && catchUpLoading) {
    return (
      <section
        className="flex flex-col gap-4 rounded-[20px] bg-surface p-5"
        aria-busy="true"
        aria-label="Chargement de la séance"
      >
        <div className="flex flex-col gap-2">
          <div className="h-3 w-28 animate-pulse rounded bg-surface2" />
          <div className="h-8 w-48 animate-pulse rounded bg-surface2" />
          <div className="h-4 w-full max-w-xs animate-pulse rounded bg-surface2" />
        </div>
        <div className="h-14 w-full animate-pulse rounded-[28px] bg-surface2" />
      </section>
    )
  }

  const showCatchUp =
    scheduleAvailable &&
    missedSession != null &&
    missedOccurrences.length > 0

  if (showCatchUp && missedSession) {
    const catchUpOccurrence = missedSession
    const sessionLabel =
      catchUpOccurrence.workoutTemplateName ||
      catchUpOccurrence.title ||
      'Séance planifiée'

    async function handleConfirmCatchUp() {
      await startPlannedSession(catchUpOccurrence)
      setCatchUpConfirmOpen(false)
    }

    return (
      <>
        <section className="flex flex-col gap-4 rounded-[20px] bg-surface p-5">
          <div className="flex flex-col gap-1.5">
            <div className="text-xs font-semibold tracking-[0.12em] text-brand-accent">
              SÉANCE MANQUÉE
            </div>
            <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
              {sessionLabel}
            </h1>
            <p className="m-0 text-sm leading-[1.45] text-text2">
              {catchUpSubtitle(missedOccurrences.length)}
            </p>
          </div>
          <Button
            variant="pill"
            disabled={isStarting}
            aria-label={`Rattraper la séance : ${sessionLabel}`}
            onClick={() => setCatchUpConfirmOpen(true)}
          >
            <Play className="size-[18px] fill-current" aria-hidden />
            {isStarting ? 'Démarrage…' : 'Rattraper la séance'}
          </Button>
        </section>

        <AlertDialog open={catchUpConfirmOpen} onOpenChange={setCatchUpConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Rattraper la séance ?</AlertDialogTitle>
              <AlertDialogDescription>
                Bonne idée de boucler{' '}
                <span className="font-semibold text-foreground">{sessionLabel}</span>{' '}
                aujourd&apos;hui. On démarre ?
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isStarting}>Plus tard</AlertDialogCancel>
              <AlertDialogAction
                disabled={isStarting}
                onClick={() => void handleConfirmCatchUp()}
              >
                {isStarting ? 'Démarrage…' : 'Commencer'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    )
  }

  return (
    <section className="flex flex-col gap-4 rounded-[20px] bg-surface p-5">
      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-semibold tracking-[0.12em] text-brand-accent">
          AUJOURD&apos;HUI
        </div>
        <h1 className="m-0 text-[28px] font-bold leading-[1.15] tracking-[-0.01em]">
          Pas de séance prévue
        </h1>
        <p className="m-0 text-sm leading-[1.45] text-text2">
          Récupérez, ou lancez une séance libre quand vous en avez envie.
        </p>
      </div>

      <div className="flex flex-col gap-2.5">
        <Button
          variant="pill"
          onClick={() => {
            void startWorkout('Séance libre').then(() =>
              navigate({ to: '/app/workout/active' }),
            )
          }}
        >
          <Play className="size-[18px] fill-current" aria-hidden />
          Démarrer une séance libre
        </Button>
        <Button variant="tonal" className="min-h-12 w-full text-[15px]" asChild>
          <Link to="/app/sessions">Choisir un modèle</Link>
        </Button>
        {activitiesAvailable ? (
          <Button variant="tonal" className="min-h-12 w-full text-[15px]" asChild>
            <Link to="/app/sport">Un autre sport</Link>
          </Button>
        ) : null}
      </div>

      {nextSession ? (
        <Link
          to="/app/planning"
          className="flex min-h-14 w-full items-center gap-3 border-t border-line bg-transparent pt-2 text-left text-foreground no-underline"
        >
          <div className="min-w-0 flex-1">
            <div className="text-xs text-text2">
              Prochaine séance · {formatRelativeScheduleDate(nextSession.date)}
            </div>
            <div className="mt-0.5 text-[15px] font-bold">
              {nextSession.workoutTemplateName || nextSession.title}
            </div>
          </div>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            className="shrink-0 text-text2"
            aria-hidden
          >
            <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      ) : null}
    </section>
  )
}
