import { Link } from '@tanstack/react-router'
import { Dumbbell } from 'lucide-react'

import { ActivityImprint } from '@/components/activity/ActivityImprint'
import { activityFormat } from '@/components/activity/formats/registry'
import { WorkoutDetailMenu } from '@/components/workout/WorkoutDetailMenu'
import { WorkoutSummaryHeader } from '@/components/workout/WorkoutSummaryHeader'
import type { WorkoutActivity } from '@/lib/activity/types'
import type { Profile, WorkoutSummary } from '@/lib/graphql/operations'
import { countWorkoutRecordSets } from '@/lib/stats/personal-records'
import {
  computeWorkoutVolume,
  formatWorkoutDateTime,
  formatWorkoutDuration,
} from '@/lib/stats/workout-metrics'
import { countWorkoutSets } from '@/hooks/useWorkouts'
import { DisplayExercise } from '@/components/workout/DisplayExerciseName'
import { cn } from '@/lib/utils'
import { ambiguousExerciseIds } from '@/lib/workout/exercise-labels'

const VISIBLE_EXERCISES = 3

type WorkoutHistoryCardProps = {
  workout: WorkoutSummary
  profile: Pick<Profile, 'display_name' | 'avatar_url' | 'is_premium'> | null | undefined
  allWorkouts?: WorkoutSummary[]
  /** Pleine largeur dans une liste (sans bordure interne). */
  variant?: 'standalone' | 'embedded'
  /** Autre sport : son empreinte et son résumé remplacent les exercices. */
  activity?: WorkoutActivity
  readOnly?: boolean
  onPress?: () => void
  className?: string
}

function formatExerciseSummary(
  entry: WorkoutSummary['workout_exercises'][number],
) {
  const setCount = entry.sets.length

  if (!entry.exercise) {
    return { setCount, exercise: null, equipment: null }
  }

  return {
    setCount,
    exercise: entry.exercise,
    equipment: entry.equipment ?? entry.exercise.equipment,
  }
}

export function WorkoutHistoryCard({
  workout,
  profile,
  allWorkouts = [],
  variant = 'standalone',
  activity,
  readOnly = false,
  onPress,
  className,
}: WorkoutHistoryCardProps) {
  const displayName = profile?.display_name ?? 'Athlète'
  const volumeKg = computeWorkoutVolume(workout)
  const recordsCount = countWorkoutRecordSets(workout, allWorkouts)
  const duration = formatWorkoutDuration(workout.started_at, workout.ended_at)
  const visibleExercises = workout.workout_exercises.slice(0, VISIBLE_EXERCISES)
  const hiddenCount = workout.workout_exercises.length - visibleExercises.length
  const ambiguousIds = ambiguousExerciseIds(
    workout.workout_exercises.map((entry) => ({ exerciseId: entry.exercise?.id })),
  )

  const body = activity ? (
    <div className="flex items-center gap-4" data-testid="activity-history-card">
      <ActivityImprint activity={activity} size={56} />
      <div className="min-w-0">
        <p className="text-lg font-bold [overflow-wrap:anywhere]">{workout.title}</p>
        <p className="text-sm text-foreground">{activityFormat(activity.format).summary(activity)}</p>
        <p className="text-xs tabular-nums text-text2">{formatWorkoutDateTime(workout.started_at)}</p>
      </div>
    </div>
  ) : (
    <>
      <WorkoutSummaryHeader
        displayName={displayName}
        avatarUrl={profile?.avatar_url ?? null}
        isPremium={profile?.is_premium ?? false}
        startedAt={workout.started_at}
        title={workout.title}
        duration={duration}
        volumeKg={volumeKg}
        recordsCount={recordsCount}
        compact
      />

      {workout.workout_exercises.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {visibleExercises.map((entry) => {
            const summary = formatExerciseSummary(entry)

            return (
              <li
                key={entry.id}
                className="flex items-center gap-2 text-sm text-text2"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface2">
                  <Dumbbell className="size-3.5 text-sage" />
                </span>
                <span className="truncate">
                  {summary.setCount} série{summary.setCount > 1 ? 's' : ''} de{' '}
                  {summary.exercise ? (
                    <DisplayExercise
                      exercise={summary.exercise}
                      equipment={summary.equipment}
                      disambiguate={ambiguousIds.has(summary.exercise.id)}
                    />
                  ) : (
                    <span>Exercice supprimé</span>
                  )}
                </span>
              </li>
            )
          })}
          {hiddenCount > 0 ? (
            <li className="pl-9 text-xs text-text2">
              Afficher {hiddenCount} exercice{hiddenCount > 1 ? 's' : ''} de plus
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="mt-3 flex items-center gap-1 text-xs text-text2">
          <Dumbbell className="size-3" />
          {countWorkoutSets(workout)} sets
        </p>
      )}
    </>
  )

  return (
    <div
      className={cn(
        'relative block w-full transition-colors',
        variant === 'standalone'
          ? 'rounded-[20px] bg-surface p-5'
          : 'w-full px-5 py-4',
        readOnly && onPress ? 'cursor-pointer' : '',
        !readOnly && variant === 'embedded' ? 'pr-14' : '',
        className,
      )}
    >
      {!readOnly ? (
        <div className="absolute right-4 top-4 z-10">
          <WorkoutDetailMenu workout={workout} activity={Boolean(activity)} compact />
        </div>
      ) : null}

      {readOnly && onPress ? (
        <button
          type="button"
          className="block w-full min-w-0 text-left"
          onClick={onPress}
        >
          {body}
        </button>
      ) : readOnly ? (
        <div className="block w-full min-w-0">{body}</div>
      ) : (
        <Link
          to="/app/workouts/$workoutId"
          params={{ workoutId: workout.id }}
          className="block w-full min-w-0"
        >
          {body}
        </Link>
      )}
    </div>
  )
}
