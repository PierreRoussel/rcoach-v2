import { createFileRoute } from '@tanstack/react-router'
import { format, formatDistanceStrict } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Trophy } from 'lucide-react'

import { WorkoutDetailContent } from '@/components/workout/WorkoutDetailContent'
import { WorkoutDetailMenu } from '@/components/workout/WorkoutDetailMenu'
import { ScaledStory } from '@/components/workout/recap/ScaledStory'
import { WorkoutStoryData } from '@/components/workout/recap/WorkoutStories'
import { BrandLogo, PageHeader, Pill } from '@/design-system'
import { useSharedWorkoutStory } from '@/hooks/useWorkoutRecap'
import { useSharedWorkoutByToken } from '@/hooks/useWorkoutSharing'
import { PageMeta } from '@/lib/seo/PageMeta'
import { sharedWorkoutMeta } from '@/lib/seo/share-meta'
import {
  computeWorkoutVolume,
  formatWorkoutVolume,
} from '@/lib/stats/workout-metrics'
import { countLabel } from '@/lib/i18n/plural'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/share/workout/$shareToken')({
  component: SharedWorkoutPage,
})

function SharedWorkoutPage() {
  const { shareToken } = Route.useParams()
  const { data: workout, isLoading, error } = useSharedWorkoutByToken(shareToken)
  const story = useSharedWorkoutStory(workout, shareToken)
  const meta = sharedWorkoutMeta(
    workout
      ? {
          title: workout.title,
          exerciseCount: workout.workout_exercises.length,
          volumeLabel: formatWorkoutVolume(computeWorkoutVolume(workout)),
        }
      : null,
  )
  const pageMeta = (
    <PageMeta noIndex title={meta.title} description={meta.description} path={`/share/workout/${shareToken}`} />
  )

  if (isLoading) {
    return (
      <div className="mx-auto min-h-svh max-w-lg bg-background p-4">
        {pageMeta}
        <p className="text-sm text-muted-foreground">Chargement…</p>
      </div>
    )
  }

  if (error || !workout) {
    return (
      <div className="mx-auto min-h-svh max-w-lg bg-background p-4">
        {pageMeta}
        <BrandLogo compact />
        <p className="mt-6 text-sm text-destructive">
          {describeActionError(error, 'Séance introuvable.')}
        </p>
      </div>
    )
  }

  const volumeKg = computeWorkoutVolume(workout)
  const duration =
    workout.ended_at != null
      ? formatDistanceStrict(
          new Date(workout.started_at),
          new Date(workout.ended_at),
          { locale: fr },
        )
      : null
  const dateLabel = format(new Date(workout.started_at), "d MMMM yyyy 'à' HH:mm", {
    locale: fr,
  })

  return (
    <div className="mx-auto min-h-svh max-w-lg bg-background p-4">
      {pageMeta}
      <BrandLogo compact />
      <div className="mt-6 space-y-4">
        {story.model && !story.isLoading ? (
          <ScaledStory>
            <WorkoutStoryData model={story.model} />
          </ScaledStory>
        ) : (
          <p role="status" className="text-center text-sm text-muted-foreground">
            Chargement de la story…
          </p>
        )}

        <div className="flex items-start justify-between gap-3">
          <PageHeader
            eyebrow="Séance partagée"
            title={workout.title}
            description={
              workout.user?.display_name
                ? `Par ${workout.user.display_name} · ${dateLabel}`
                : dateLabel
            }
            className="min-w-0 flex-1"
          />
          <WorkoutDetailMenu workout={workout} variant="shared" />
        </div>

        <div className="flex flex-wrap gap-2">
          {duration ? <Pill tone="secondary">{duration}</Pill> : null}
          <Pill tone="solid-primary">{formatWorkoutVolume(volumeKg)}</Pill>
          <Pill tone="solid-gold" className="gap-1">
            <Trophy className="size-3" />
            {countLabel(workout.workout_exercises.length, 'exercice')}
          </Pill>
        </div>

        <WorkoutDetailContent
          workout={workout}
          authorName={workout.user?.display_name}
        />
      </div>
    </div>
  )
}
