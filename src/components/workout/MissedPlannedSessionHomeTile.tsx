import { useState } from 'react'
import { Play, Sparkles } from 'lucide-react'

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
import { HomeNotificationTile } from '@/design-system'
import { useStartPlannedSession } from '@/hooks/useStartPlannedSession'
import { useYesterdayMissedCatchUp } from '@/hooks/useYesterdayMissedCatchUp'
import type { ScheduleOccurrence } from '@/lib/schedule/expand-occurrences'
import { useActiveWorkoutStore } from '@/lib/workout/active-store'

function formatMissedSessionMessage(occurrences: ScheduleOccurrence[]): string {
  const primary = occurrences[0]
  if (!primary) {
    return ''
  }

  const label = primary.title || primary.workoutTemplateName || 'Séance planifiée'
  const suffix =
    occurrences.length > 1
      ? ` (+${occurrences.length - 1} autre${occurrences.length > 2 ? 's' : ''})`
      : ''

  return `${label} — tu peux encore la rattraper aujourd'hui${suffix}`
}

export function MissedPlannedSessionHomeTile() {
  const activeWorkoutStartedAt = useActiveWorkoutStore((state) => state.startedAt)
  const {
    scheduleAvailable,
    isLoading,
    missedOccurrences,
    primaryOccurrence,
  } = useYesterdayMissedCatchUp()
  const { startPlannedSession, isStarting } = useStartPlannedSession()
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (
    !scheduleAvailable ||
    isLoading ||
    activeWorkoutStartedAt ||
    missedOccurrences.length === 0 ||
    !primaryOccurrence
  ) {
    return null
  }

  const catchUpOccurrence = primaryOccurrence
  const sessionLabel =
    catchUpOccurrence.title ||
    catchUpOccurrence.workoutTemplateName ||
    'Séance planifiée'

  async function handleConfirmStart() {
    await startPlannedSession(catchUpOccurrence)
    setConfirmOpen(false)
  }

  return (
    <>
      <HomeNotificationTile
        tone="encouraging"
        eyebrow="Encore le temps"
        title={formatMissedSessionMessage(missedOccurrences)}
        actionLabel="Lancer la séance"
        actionIcon={Play}
        icon={Sparkles}
        ariaLabel={`Rattraper la séance : ${sessionLabel}`}
        onClick={() => setConfirmOpen(true)}
      />

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rattraper la séance ?</AlertDialogTitle>
            <AlertDialogDescription>
              Bonne idée de boucler{' '}
              <span className="font-semibold text-foreground">{sessionLabel}</span> aujourd&apos;hui.
              On démarre ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isStarting}>Plus tard</AlertDialogCancel>
            <AlertDialogAction disabled={isStarting} onClick={() => void handleConfirmStart()}>
              {isStarting ? 'Démarrage…' : 'Commencer'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
