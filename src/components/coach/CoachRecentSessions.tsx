import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Pill } from '@/design-system'
import { formatWorkoutStartLabel } from '@/lib/coach/client-dashboard'
import { countLabel } from '@/lib/i18n/plural'

type RecentSession = {
  id: string
  title?: string | null
  started_at: string
  user: { id: string; display_name: string | null }
  workout_exercises: unknown[]
}

type CoachRecentSessionsProps = {
  workouts: RecentSession[]
  title?: string
  description?: string
  /** Lien « Voir tout » vers les statistiques (masqué sur la page statistiques elle-même). */
  showSeeAll?: boolean
  emptyText?: string
}

/** Dernières séances des clients : chaque ligne ouvre la séance en lecture. */
export function CoachRecentSessions({
  workouts,
  title = 'Activité récente',
  description = 'Dernières séances de vos clients actifs.',
  showSeeAll = true,
  emptyText = 'Aucune séance récente à afficher.',
}: CoachRecentSessionsProps) {
  return (
    <Card className="rounded-2xl border-0" data-testid="coach-recent-sessions">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="font-display font-black">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {showSeeAll ? (
            <Button variant="soft" size="sm" className="rounded-full" asChild>
              <Link to="/coach/analytics">Voir tout</Link>
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {workouts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        ) : null}
        {workouts.map((workout) => (
          <Link
            key={workout.id}
            to="/coach/clients/$athleteId/workouts/$workoutId"
            params={{ athleteId: workout.user.id, workoutId: workout.id }}
            className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-surface2 p-3 transition-colors hover:bg-muted focus-visible:outline-3 focus-visible:outline-offset-3"
            data-testid="coach-recent-session-link"
          >
            <div className="min-w-0">
              <p className="truncate font-display font-bold">{workout.title || 'Séance'}</p>
              <p className="truncate text-xs text-muted-foreground">
                {workout.user.display_name || 'Client'} · {formatWorkoutStartLabel(workout.started_at)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Pill tone="default">{countLabel(workout.workout_exercises.length, 'exercice')}</Pill>
              <ChevronRight className="size-4 text-text3" aria-hidden />
            </div>
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}
