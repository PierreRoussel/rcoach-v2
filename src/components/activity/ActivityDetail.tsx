import { ActivityHeartRateCard } from '@/components/activity/ActivityHeartRateCard'
import { ActivityImprint } from '@/components/activity/ActivityImprint'
import { ActivityShell } from '@/components/activity/ActivityShell'
import { EffortRing } from '@/components/activity/EffortRing'
import { activityFormat } from '@/components/activity/formats/registry'
import { RecapCard } from '@/components/activity/parts'
import { WorkoutDetailMenu } from '@/components/workout/WorkoutDetailMenu'
import { usePreviousActivities } from '@/hooks/useActivities'
import { useActivityHeartRate } from '@/hooks/useActivityHeartRate'
import { activityEffort } from '@/lib/activity/effort'
import { formatActivityDuration } from '@/lib/activity/format'
import type { WorkoutActivity } from '@/lib/activity/types'
import type { WorkoutDetail } from '@/lib/graphql/operations'
import { formatWorkoutDateTime } from '@/lib/stats/workout-metrics'
import { effortScoreFromPerMinute } from '@/lib/workout/recap-metrics'

/** Récap d'une séance hors musculation. */
export function ActivityDetail({ workout, activity }: { workout: WorkoutDetail; activity: WorkoutActivity }) {
  const format = activityFormat(activity.format)
  const { data: previous = [] } = usePreviousActivities(activity, workout.started_at)
  const heartRate = useActivityHeartRate(activity, workout)
  // Mesuré par la montre, sinon déduit du ressenti.
  const effort = heartRate?.perMinute.some(Boolean)
    ? effortScoreFromPerMinute(heartRate.perMinute, heartRate.ref)
    : activityEffort(activity.moving_seconds, activity.workout?.feedback?.perceived_effort)
  const last = previous[0]
  const stats = [
    { label: 'Durée', value: formatActivityDuration(activity.moving_seconds) },
    ...(format.stats?.(activity) ?? []),
    ...(format.Headline && effort !== null
      ? [{ label: 'Effort', value: effort.toLocaleString('fr-FR', { minimumFractionDigits: 1 }) }]
      : []),
  ]

  return (
    <ActivityShell color={format.color} testId="activity-detail">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.01em] [overflow-wrap:anywhere]">
            {workout.title}
          </h1>
          <p className="mt-1 text-sm text-text2">{formatWorkoutDateTime(workout.started_at)}</p>
        </div>
        <WorkoutDetailMenu workout={workout} activity />
      </div>

      <div className="grid min-h-[230px] place-items-center">
        {format.Headline ? (
          <format.Headline activity={activity} previous={previous} />
        ) : effort === null ? (
          <ActivityImprint activity={activity} size={200} />
        ) : (
          <EffortRing score={effort} />
        )}
      </div>

      <dl className="flex rounded-[20px] bg-surface px-2 py-4 text-center">
        {stats.map(({ label, value }) => (
          <div key={label} className="flex min-w-0 flex-1 flex-col-reverse">
            <dt className="text-sm text-text2">{label}</dt>
            <dd className="text-xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      {format.Recap ? <format.Recap activity={activity} previous={previous} /> : null}

      {heartRate ? <ActivityHeartRateCard heartRate={heartRate} /> : null}

      {last ? (
        <RecapCard title="La fois d’avant">
          <div className="flex items-center gap-4">
            <ActivityImprint activity={last} size={56} />
            <div className="min-w-0">
              <p className="font-semibold">{format.summary(last)}</p>
              {last.workout?.started_at ? (
                <p className="text-sm text-text2">{formatWorkoutDateTime(last.workout.started_at)}</p>
              ) : null}
            </div>
          </div>
        </RecapCard>
      ) : (
        <p className="text-center text-sm text-text2">Ta première séance notée dans ce sport.</p>
      )}
    </ActivityShell>
  )
}
