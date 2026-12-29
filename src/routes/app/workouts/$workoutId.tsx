import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, BarChart2, Dumbbell } from 'lucide-react'
import { useMemo, useState } from 'react'
import { z } from 'zod'

import { ActivityDetail } from '@/components/activity/ActivityDetail'
import {
  ExerciseStatsDrawer,
  type ExerciseStatsDrawerTarget,
} from '@/components/stats/ExerciseStatsDrawer'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { CARD } from '@/components/group-class/class-ui'
import { StoredWorkoutRecapScreen } from '@/components/workout/recap/StoredWorkoutRecapScreen'
import { WorkoutDetailMenu } from '@/components/workout/WorkoutDetailMenu'
import { WorkoutRecordsDrawer } from '@/components/workout/WorkoutRecordsDrawer'
import { WorkoutSummaryHeader } from '@/components/workout/WorkoutSummaryHeader'
import { ListSkeleton, Pill } from '@/design-system'
import { DisplayExercise } from '@/components/workout/DisplayExerciseName'
import { useWorkoutActivities } from '@/hooks/useActivities'
import { useGroupClassWorkout } from '@/hooks/useGroupClassBookings'
import { useMyProfile } from '@/hooks/useProfile'
import { useRecordHistory } from '@/hooks/useRecordHistory'
import { useMyWorkouts, useWorkoutById } from '@/hooks/useWorkouts'
import { detectWorkoutPersonalRecords } from '@/lib/stats/personal-records'
import {
  computeWorkoutVolume,
  formatWorkoutDuration,
} from '@/lib/stats/workout-metrics'
import { parseRecapSearchFlag } from '@/lib/workout/recap-history'
import { MISSING_EXERCISE } from '@/lib/workout/translate-exercise-name'
import { formatLineSetSummary } from '@/lib/stats/exercise-metric'
import { countLabel } from '@/lib/i18n/plural'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/app/workouts/$workoutId')({
  validateSearch: z.object({
    /** Deep-link `?recap=1` : rouvre le récap Bento de la séance. */
    recap: z
      .unknown()
      .transform((value) => (parseRecapSearchFlag(value) ? 1 : undefined))
      .optional(),
  }),
  component: WorkoutDetailPage,
})

const NO_WORKOUT: string[] = []

function WorkoutDetailPage() {
  const { workoutId } = Route.useParams()
  const { recap } = Route.useSearch()
  const navigate = useNavigate()
  const { data: workout, isLoading, error } = useWorkoutById(workoutId)
  const { data: profile } = useMyProfile()
  const { data: recentWorkouts } = useMyWorkouts()
  // Repli sur les 100 dernières séances si l'historique complet n'est pas lisible.
  const allWorkouts = useRecordHistory(workout) ?? recentWorkouts
  // Une séance de musculation a toujours des exercices : pas de lecture en plus pour elle.
  const maybeActivity = workout?.workout_exercises.length === 0
  const { byWorkout: activities, isLoading: activityLoading } = useWorkoutActivities(
    maybeActivity ? [workoutId] : NO_WORKOUT,
  )
  const activity = maybeActivity ? activities.get(workoutId) : undefined
  const classWorkout = useGroupClassWorkout(workoutId)
  const [recordsDrawerOpen, setRecordsDrawerOpen] = useState(false)
  const [statsExercise, setStatsExercise] = useState<ExerciseStatsDrawerTarget | null>(null)

  const personalRecords = useMemo(
    () => (workout ? detectWorkoutPersonalRecords(workout, allWorkouts ?? []) : []),
    [workout, allWorkouts],
  )

  if (isLoading || activityLoading) {
    return <ListSkeleton rows={3} label="Chargement de la séance" />
  }

  if (error || !workout) {
    return (
      <p className="text-sm text-destructive">
        {describeActionError(error, 'Séance introuvable.')}
      </p>
    )
  }

  const duration = formatWorkoutDuration(workout.started_at, workout.ended_at)
  const volumeKg = computeWorkoutVolume(workout)
  const isClassOnly = classWorkout.data?.linked === true && workout.workout_exercises.length === 0

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/app/sessions" search={{ tab: 'history' }}>
          <ArrowLeft className="size-4" />
          Historique
        </Link>
      </Button>

      {activity ? (
        <ActivityDetail workout={workout} activity={activity} />
      ) : (
      <WorkoutSummaryHeader
        displayName={profile?.display_name ?? 'Athlète'}
        avatarUrl={profile?.avatar_url ?? null}
        isPremium={profile?.is_premium ?? false}
        startedAt={workout.started_at}
        title={workout.title}
        duration={duration}
        volumeKg={volumeKg}
        recordsCount={personalRecords.length}
        onRecordsClick={() => setRecordsDrawerOpen(true)}
        actions={<WorkoutDetailMenu workout={workout} />}
      />
      )}

      <StoredWorkoutRecapScreen
        open={recap === 1}
        workout={workout}
        onClose={() =>
          void navigate({
            to: '/app/workouts/$workoutId',
            params: { workoutId },
            search: {},
            replace: true,
          })
        }
      />

      {classWorkout.data?.linked ? (
        <section className={CARD}>
          <div>
            <h2 className="text-lg font-bold">
              {classWorkout.data.coach_name ? `Cours avec ${classWorkout.data.coach_name}` : 'Cours collectif'}
            </h2>
            <p className="text-sm text-text2">Ton ressenti, ton cardio et l’écart avec ta dernière venue.</p>
          </div>
          <Button variant="pill" asChild>
            <Link to="/app/workouts/$workoutId" params={{ workoutId }} search={{ recap: 1 }}>
              Voir mon récap
            </Link>
          </Button>
        </section>
      ) : null}

      <WorkoutRecordsDrawer
        open={recordsDrawerOpen}
        onOpenChange={setRecordsDrawerOpen}
        records={personalRecords}
        workoutTitle={workout.title}
      />

      <ExerciseStatsDrawer
        open={statsExercise != null}
        onOpenChange={(open) => {
          if (!open) {
            setStatsExercise(null)
          }
        }}
        exercise={statsExercise}
      />

      {workout.notes ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            {workout.notes}
          </CardContent>
        </Card>
      ) : null}

      {activity ? null : (
      <Card>
        <CardHeader>
          <CardTitle className="font-display font-bold">Exercices</CardTitle>
          <CardDescription>
            {isClassOnly ? 'Aucune série notée pendant ce cours.' : countLabel(workout.workout_exercises.length, 'exercice enregistré', 'exercices enregistrés')}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {workout.workout_exercises.map((entry) => {
            const exercise = entry.exercise
            return (
            <button
              key={entry.id}
              type="button"
              className="w-full rounded-xl bg-surface2 p-4 text-left transition-colors hover:bg-surface2/80"
              aria-label={`Voir les statistiques de ${exercise?.name_fr ?? exercise?.name ?? MISSING_EXERCISE.name}`}
              disabled={!exercise}
              onClick={() => {
                if (!exercise) return
                setStatsExercise({
                  exerciseId: exercise.id,
                  exerciseName: exercise.name,
                  exerciseNameFr: exercise.name_fr,
                  muscleGroup: exercise.muscle_group,
                  equipment: exercise.equipment,
                })
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-display font-bold">
                    <DisplayExercise exercise={exercise ?? MISSING_EXERCISE} className="font-display font-bold" />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {exercise?.muscle_group ?? '—'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span
                    className="flex size-8 items-center justify-center text-muted-foreground"
                    aria-hidden
                  >
                    <BarChart2 className="size-4" />
                  </span>
                  <Pill tone="secondary">
                    <Dumbbell className="size-3" />
                    {entry.sets.length} sets
                  </Pill>
                </div>
              </div>
              {entry.sets.length > 0 ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {entry.sets.map((set) => (
                    <li
                      key={set.set_index}
                      className="flex items-center justify-between rounded-xl bg-surface px-3 py-2"
                    >
                      <span className="font-data text-xs text-muted-foreground">
                        Set {set.set_index + 1}
                        {set.set_type !== 'normal' ? ` · ${set.set_type}` : ''}
                      </span>
                      <span className="font-medium">
                        {formatLineSetSummary(set, entry) ?? '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </button>
          )
          })}
        </CardContent>
      </Card>
      )}
    </div>
  )
}
