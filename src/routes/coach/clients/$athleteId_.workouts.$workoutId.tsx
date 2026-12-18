import { createFileRoute, Link } from '@tanstack/react-router'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { ArrowLeft } from 'lucide-react'

import { WorkoutDetailContent } from '@/components/workout/WorkoutDetailContent'
import { CoachPageTitle } from '@/components/coach/CoachPageTitle'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/design-system'
import { useWorkoutById } from '@/hooks/useWorkouts'
import { describeActionError } from '@/lib/ui/query-error'

export const Route = createFileRoute('/coach/clients/$athleteId_/workouts/$workoutId')({
  component: CoachClientWorkoutPage,
})

/** Détail d'une séance d'un client, en lecture seule (audit P1-02). */
function CoachClientWorkoutPage() {
  const { athleteId, workoutId } = Route.useParams()
  const { data: workout, isLoading, error } = useWorkoutById(workoutId)

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <CoachPageTitle title={workout?.title ? `${workout.title} · Séance client` : 'Séance client'} />
      <Button variant="tonal" size="sm" className="rounded-full" asChild>
        <Link to="/coach/clients/$athleteId" params={{ athleteId }}>
          <ArrowLeft className="mr-1 size-4" />
          Fiche client
        </Link>
      </Button>
      {isLoading ? <p className="text-sm text-text2">Chargement de la séance…</p> : null}
      {error ? (
        <p className="text-sm text-destructive">
          {describeActionError(error, 'Erreur de chargement')}
        </p>
      ) : null}
      {!isLoading && !error && !workout ? (
        <p className="text-sm text-text2">Séance introuvable ou plus accessible.</p>
      ) : null}
      {workout ? (
        <>
          <PageHeader
            eyebrow="Séance du client"
            title={workout.title}
            description={format(new Date(workout.started_at), 'EEEE d MMMM yyyy', { locale: fr })}
          />
          <WorkoutDetailContent workout={workout} />
        </>
      ) : null}
    </div>
  )
}
