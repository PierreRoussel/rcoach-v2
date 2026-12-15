import { useState } from 'react'

import { WorkoutShareDialog } from '@/components/workout/WorkoutShareDialog'
import { useStoredWorkoutRecap } from '@/hooks/useWorkoutRecap'
import type { WorkoutDetail, WorkoutSummary } from '@/lib/graphql/operations'
import { storedRecapErrorMessage } from '@/lib/workout/recap-history'

import { CloseIcon } from './icons'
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
  const recap = useStoredWorkoutRecap(workout, open)

  if (!open) {
    return null
  }

  if (recap.status !== 'ready') {
    return (
      <div
        className="rcp rcp-screen"
        role="dialog"
        aria-modal="true"
        aria-label="Récap de séance"
        data-testid="workout-recap-screen-status"
      >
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
      </div>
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
          onClose()
        }}
        onShare={() => setShareOpen(true)}
        onViewDetails={onViewDetails}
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
