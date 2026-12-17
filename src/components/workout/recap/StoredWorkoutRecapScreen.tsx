import { useState } from 'react'

import { FeedPublishDrawer } from '@/components/social/feed/FeedPublishDrawer'
import { WorkoutShareDialog } from '@/components/workout/WorkoutShareDialog'
import { useMyFeedPostId } from '@/hooks/useFeed'
import { useStoredWorkoutRecap } from '@/hooks/useWorkoutRecap'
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

  if (!open) {
    return null
  }

  if (recap.status !== 'ready') {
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
              : 'Chargement du récap...'}
          </p>
        </div>
      </RecapScreenShell>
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
