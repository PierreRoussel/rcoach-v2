import { useEffect, useState } from 'react'

import { ClassRecapScreen } from '@/components/group-class/recap/ClassRecapScreen'
import {
  ClassHeartTiles,
  ClassRecapFooter,
  FeelingTile,
} from '@/components/group-class/recap/ClassRecapSections'
import { FeedPublishDrawer } from '@/components/social/feed/FeedPublishDrawer'
import { WorkoutShareDialog } from '@/components/workout/WorkoutShareDialog'
import { useMyFeedPostId } from '@/hooks/useFeed'
import { useGroupClassWorkout, useSetBookingOptions } from '@/hooks/useGroupClassBookings'
import { useStoredWorkoutRecap } from '@/hooks/useWorkoutRecap'
import { compareWithLastVisit } from '@/lib/group-class/compare'
import type { WorkoutDetail, WorkoutSummary } from '@/lib/graphql/operations'
import { storedRecapErrorMessage } from '@/lib/workout/recap-history'

import { CloseIcon } from './icons'
import { RecapScreenShell } from './RecapScreenShell'
import { WorkoutRecapScreen } from './WorkoutRecapScreen'

type StoredWorkoutRecapScreenProps = {
  open: boolean
  workout: (WorkoutDetail | WorkoutSummary) & { share_token?: string | null }
  onClose: () => void
  /** Absent → « Voir le détail des séries » masqué. */
  onViewDetails?: () => void
}

/** Récap Bento d'une séance passée (historique) : pas de célébrations, partage via stories. */
export function StoredWorkoutRecapScreen({
  open,
  workout,
  onClose,
  onViewDetails,
}: StoredWorkoutRecapScreenProps) {
  const [shareOpen, setShareOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const feedPostId = useMyFeedPostId(workout.id, open)
  const recap = useStoredWorkoutRecap(workout, open)
  const classWorkout = useGroupClassWorkout(workout.id, open)
  const markOpened = useSetBookingOptions().mutate
  const classSessionId = classWorkout.data?.linked ? classWorkout.data.session_id : null

  // Récap ouvert : la carte « Séance ajoutée » de l'accueil a fait son travail.
  useEffect(() => {
    if (open && classSessionId) markOpened({ sessionId: classSessionId, recap_opened: true })
  }, [open, classSessionId, markOpened])

  if (!open) {
    return null
  }

  if (recap.status !== 'ready' || classWorkout.isLoading) {
    return (
      <RecapScreenShell testId="workout-recap-screen-status" onClose={onClose}>
        <div className="rcp-ph">
          <div className="rcp-topb">
            <button type="button" className="rcp-rb" aria-label="Fermer" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
          <p role={recap.status === 'error' ? 'alert' : 'status'} className="rcp-eb">
            {recap.status === 'error'
              ? storedRecapErrorMessage(recap.error)
              : 'Chargement du récap…'}
          </p>
        </div>
      </RecapScreenShell>
    )
  }

  const classContext = classWorkout.data?.linked ? classWorkout.data : null
  const comparison = classContext
    ? compareWithLastVisit({
        startedAt: workout.started_at,
        timeZone: classContext.time_zone,
        heart: recap.model.heart,
        summary: recap.model.heartSummary,
        previous: classContext.previous,
      })
    : null

  if (classContext && comparison && workout.workout_exercises.length === 0) {
    return (
      <>
        <ClassRecapScreen
          workout={workout}
          model={recap.model}
          context={classContext}
          comparison={comparison}
          onClose={() => {
            setShareOpen(false)
            onClose()
          }}
          onShare={() => setShareOpen(true)}
        />
        <WorkoutShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          workout={workout}
          recapModel={recap.model}
        />
      </>
    )
  }

  return (
    <>
      <WorkoutRecapScreen
        open
        model={recap.model}
        records={recap.records}
        onClose={() => {
          setShareOpen(false)
          setPublishOpen(false)
          onClose()
        }}
        onShare={() => setShareOpen(true)}
        onPublishToFeed={feedPostId.isSuccess ? () => setPublishOpen(true) : undefined}
        publishedToFeed={Boolean(feedPostId.data)}
        onViewDetails={onViewDetails}
        classTiles={
          classContext && comparison ? (
            <>
              <ClassHeartTiles model={recap.model} context={classContext} comparison={comparison} />
              <FeelingTile workout={workout} context={classContext} comparison={comparison} />
              <ClassRecapFooter workout={workout} context={classContext} onLeave={onClose} />
            </>
          ) : null
        }
      />
      <WorkoutShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        workout={workout}
        recapModel={recap.model}
      />
      <FeedPublishDrawer
        open={publishOpen}
        onOpenChange={setPublishOpen}
        workoutId={workout.id}
        model={recap.model}
      />
    </>
  )
}
