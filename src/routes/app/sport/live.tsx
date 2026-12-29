import { createFileRoute, Navigate } from '@tanstack/react-router'
import { useState } from 'react'

import { ActivityFinish } from '@/components/activity/ActivityFinish'
import { ActivityLive } from '@/components/activity/ActivityLive'
import { ListSkeleton } from '@/design-system'
import { useActivityStatus, useActivityStore } from '@/lib/activity/activity-store'

export const Route = createFileRoute('/app/sport/live')({
  component: ActivityLivePage,
})

function ActivityLivePage() {
  const draft = useActivityStore((state) => state.draft)
  const hydrated = useActivityStore((state) => state.hydrated)
  const status = useActivityStatus()
  // Séance enregistrée ou supprimée ici : l'écran attend la navigation déjà lancée.
  const [opened, setOpened] = useState(false)
  if (draft && !opened) setOpened(true)
  if (!draft) {
    return hydrated && !opened ? <Navigate to="/app/sport" replace /> : <ListSkeleton rows={3} label="Chargement de la séance" />
  }
  return status === 'finished' ? (
    <ActivityFinish draft={draft} />
  ) : (
    <ActivityLive draft={draft} />
  )
}
